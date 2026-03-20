/* =============================================
   game.js - 메인 게임 루프 & 상태 관리
   ============================================= */
'use strict';

const Game = (() => {
    /* ======== 상태 ======== */
    let _state = null;
    let _lastTime = 0;
    let _rafId = null;

    // 특수 효과 시스템
    let _screenShake = new ScreenShake();
    let _comboDisplay = new ComboDisplay();

    /* ======== 게임 초기화 ======== */
    function startGame() {
        // 기존 루프 정지
        if (_rafId) cancelAnimationFrame(_rafId);

        // 화면을 먼저 표시해야 game-area의 실제 치수를 구할 수 있음
        UI.showScreen('game-screen');

        // 레이아웃이 계산된 후 초기화 (requestAnimationFrame으로 1프레임 대기)
        requestAnimationFrame(_initGame);
    }

    function _initGame() {
        SoundSystem.init();
        const area = document.getElementById('game-area');
        const canvas = document.getElementById('game-canvas');
        const cols = CONFIG.MAP_GRID[0].length;
        const rows = CONFIG.MAP_GRID.length;

        // 실제 game-area 치수로 셀 크기 결정 (모바일 포함)
        const areaW = area.clientWidth || window.innerWidth;
        const areaH = area.clientHeight || (window.innerHeight - (window.innerWidth <= 640 ? 190 : 220));
        const cellByW = Math.floor(areaW / cols);
        const cellByH = Math.floor(areaH / rows);
        const minCell = window.innerWidth <= 640 ? 22 : 45;
        const cellSize = Math.max(minCell, Math.min(cellByW, cellByH, 80));

        const W = cols * cellSize;
        const H = rows * cellSize;

        Renderer.init(canvas);
        Renderer.resize(W, H, cellSize);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';

        // 경로 계산
        Pathfinder.buildPath(CONFIG.MAP_GRID, cellSize);

        // 특수 효과 초기화
        _screenShake = new ScreenShake();
        _comboDisplay = new ComboDisplay();

        // 상태 초기화
        _state = {
            lives: CONFIG.STARTING_LIVES,
            gold: CONFIG.STARTING_GOLD,
            score: 0,
            totalKills: 0,
            wave: 0,
            speed: 1,
            paused: false,
            phase: 'idle', // idle | spawning | wave | between
            towers: [],
            enemies: [],
            projectiles: [],
            particles: [],
            floatingTexts: [],    // 플로팅 데미지 숫자
            explosionRings: [],   // AOE 폭발 링
            powerUps: [],         // 파워업 아이템
            bossWarnings: [],     // 보스 경고 이펙트
            damageBoostTimer: 0,  // 데미지 부스트 남은 시간

            // 웨이브 스폰 상태
            _spawnQueue: [],
            _spawnTimer: 0,
            _enemiesLeft: 0,
            _bossWarningShown: false,

            cellSize,
            cols, rows,
        };

        UI.buildTowerShop();
        UI.updateHUD(_state);
        UI.setWaveBtn(true, '첫 웨이브 시작!');
        UI.updateTowerCardAffordability(_state.gold);

        // 입력 이벤트 등록 (마우스 + 터치)
        _registerInputs(canvas, cellSize);

        // 벚꽃 파티클
        _initSakura();

        // 게임 루프 시작
        _lastTime = performance.now();
        _rafId = requestAnimationFrame(_loop);
    }

    function stopGame() {
        if (_rafId) { cancelAnimationFrame(_rafId); _rafId = null; }
    }

    /* ======== 웨이브 시작 ======== */
    function startWave() {
        if (!_state || _state.phase !== 'idle') return;
        if (_state.wave >= CONFIG.TOTAL_WAVES) return;

        SoundSystem.resume();
        _state.wave++;
        if (_state.wave === 1) SoundSystem.startMusic();
        SoundSystem.playWaveStart();
        const waveDef = WAVES[_state.wave - 1];

        // 보스 웨이브 경고
        const hasBoss = waveDef.groups.some(g => g.type === 'boss');
        _state._bossWarningShown = false;
        if (hasBoss) {
            const canvas = Renderer.getCanvas();
            _state.bossWarnings.push(new BossWarning(canvas.width, canvas.height));
            _screenShake.shake(4, 1.0);
            SoundSystem.playBossWarning();
        }

        // 스폰 큐 빌드
        _state._spawnQueue = [];
        waveDef.groups.forEach(group => {
            let delay = 0;
            for (let i = 0; i < group.count; i++) {
                _state._spawnQueue.push({ type: group.type, delay });
                delay += group.interval;
            }
        });
        // 딜레이 기준 정렬
        _state._spawnQueue.sort((a, b) => a.delay - b.delay);

        _state._spawnTimer = 0;
        _state._enemiesLeft = _state._spawnQueue.length;
        _state.phase = 'spawning';

        UI.setWaveBtn(false, `웨이브 ${_state.wave} 진행중...`);
        UI.showWaveAnnounce(`⚔️ 웨이브 ${_state.wave} 시작!`);
    }

    /* ======== 게임 루프 ======== */
    function _loop(now) {
        if (!_state) return;
        _rafId = requestAnimationFrame(_loop);

        const rawDt = Math.min((now - _lastTime) / 1000, 0.05); // 최대 50ms
        _lastTime = now;

        if (_state.paused) {
            _render();
            return;
        }

        const dt = rawDt * _state.speed;
        _update(dt);
        _render();
    }

    /* ======== 업데이트 ======== */
    function _update(dt) {
        // 스폰
        if (_state.phase === 'spawning') {
            _state._spawnTimer += dt;
            while (_state._spawnQueue.length > 0 &&
                _state._spawnTimer >= _state._spawnQueue[0].delay) {
                const item = _state._spawnQueue.shift();
                _spawnEnemy(item.type);
            }
            if (_state._spawnQueue.length === 0) {
                _state.phase = 'wave';
            }
        }

        // 적 이동
        _state.enemies.forEach(e => {
            if (!e.isDead) e.update(dt);
        });

        // 적 도달 처리
        _state.enemies.forEach(e => {
            if (e.isReached) {
                _state.lives = Math.max(0, _state.lives - 1);
                UI.pulseHUD('hud-lives');
                SoundSystem.playAlert();
            }
        });

        // 죽은 적 제거
        _state.enemies = _state.enemies.filter(e => !e.isDead);

        // 데미지 부스트 타이머
        if (_state.damageBoostTimer > 0) {
            _state.damageBoostTimer -= dt;
            if (_state.damageBoostTimer <= 0) {
                _state.towers.forEach(t => { t._damageBoost = 0; });
                UI.toast('⚡ 데미지 부스트 종료!', 'info');
            }
        }

        // 타워 공격
        _state.towers.forEach(t => {
            const projs = t.update(dt, _state.enemies, _state.towers);
            _state.projectiles.push(...projs);
        });

        // 투사체 이동
        _state.projectiles.forEach(p => {
            p.update(dt, _state.enemies);
            // 적중 시 특수 효과 생성
            if (p.isDone && p._hitResult) {
                const hit = p._hitResult;
                // AOE 폭발 링
                if (hit.aoe > 0) {
                    _state.explosionRings.push(new ExplosionRing(hit.x, hit.y, hit.aoe, p.color));
                }
                // 크리티컬 플래시
                if (hit.isCritical) {
                    _state.floatingTexts.push(new FloatingText(
                        hit.x, hit.y, `크리티컬! ${p.damage}`, '#ff0', 18, true
                    ));
                    // 크리티컬 파티클
                    for (let i = 0; i < 4; i++) {
                        const spark = new Particle(hit.x, hit.y, '#ffd700', 'star');
                        spark.vx = (Math.random() - 0.5) * 6;
                        spark.vy = (Math.random() - 0.5) * 6 - 3;
                        spark.size = Math.random() * 4 + 3;
                        _state.particles.push(spark);
                    }
                } else {
                    // 일반 데미지 숫자
                    _state.floatingTexts.push(new FloatingText(
                        hit.x, hit.y, `${p.damage}`, '#fff', 12, false
                    ));
                }
            }
        });
        _state.projectiles = _state.projectiles.filter(p => !p.isDone);

        // 파티클
        _state.particles.forEach(p => p.update(dt));
        _state.particles = _state.particles.filter(p => !p.isDone);

        // 플로팅 텍스트
        _state.floatingTexts.forEach(ft => ft.update(dt));
        _state.floatingTexts = _state.floatingTexts.filter(ft => !ft.isDone);

        // 폭발 링
        _state.explosionRings.forEach(r => r.update(dt));
        _state.explosionRings = _state.explosionRings.filter(r => !r.isDone);

        // 파워업
        _state.powerUps.forEach(pu => pu.update(dt));
        _state.powerUps = _state.powerUps.filter(pu => !pu.isDone);

        // 보스 경고
        _state.bossWarnings.forEach(w => w.update(dt));
        _state.bossWarnings = _state.bossWarnings.filter(w => !w.isDone);

        // 콤보 디스플레이
        _comboDisplay.update(dt);

        // 화면 흔들림
        _screenShake.update(dt);

        // 웨이브 완료 체크
        if (_state.phase === 'wave' && _state.enemies.length === 0) {
            _waveComplete();
        }

        // 게임 오버
        if (_state.lives <= 0) {
            _gameOver();
            return;
        }

        UI.updateHUD(_state);
        UI.updateTowerCardAffordability(_state.gold);
    }

    function _spawnEnemy(type) {
        const enemy = new Enemy(type, _state.wave, Pathfinder.getPath());
        _state.enemies.push(enemy);
        // 처치 이벤트 래핑
        const origTakeDamage = enemy.takeDamage.bind(enemy);
        enemy.takeDamage = function (amount) {
            const wasDead = this.isDead;
            origTakeDamage(amount);
            if (this.isDead && !wasDead && !this.isReached) {
                // 콤보 보너스
                const comboCount = _comboDisplay.addKill(this.x, this.y);
                const comboMultiplier = _comboDisplay.getBonusMultiplier();

                // 보상
                const goldReward = Math.round(this.reward * comboMultiplier);
                _state.gold += goldReward;
                _state.score += Math.round(this.reward * 10 * comboMultiplier);
                _state.totalKills++;
                UI.pulseHUD('hud-gold');
                SoundSystem.playEnemyDeath();

                // 골드 획득 텍스트
                const goldColor = comboMultiplier > 1 ? '#ffaa00' : '#ffd700';
                _state.floatingTexts.push(new FloatingText(
                    this.x, this.y - 15, `+${goldReward}✨`, goldColor, 13, false
                ));

                // 콤보 텍스트 (5 이상)
                if (comboCount >= 5 && comboCount % 5 === 0) {
                    UI.toast(`🔥 ${comboCount} COMBO! +${Math.round((comboMultiplier - 1) * 100)}% 보너스!`, 'success');
                }

                // 보스 처치 시 화면 흔들림
                if (this.defId === 'boss') {
                    _screenShake.shake(12, 0.5);
                    SoundSystem.playBossDefeat();
                    // 보스 전용 파티클 폭발
                    for (let i = 0; i < 20; i++) {
                        const types = ['circle', 'star', 'ring', 'spark'];
                        const p = new Particle(
                            this.x, this.y,
                            ['#ffd700', '#ff6600', '#ff0000', '#fff'][Math.floor(Math.random() * 4)],
                            types[Math.floor(Math.random() * 4)]
                        );
                        p.vx = (Math.random() - 0.5) * 8;
                        p.vy = (Math.random() - 0.5) * 8 - 3;
                        p.size = Math.random() * 8 + 4;
                        p.life = Math.random() * 0.8 + 0.5;
                        p.maxLife = p.life;
                        _state.particles.push(p);
                    }
                } else {
                    // 일반 처치 파티클 (다양한 타입)
                    for (let i = 0; i < 8; i++) {
                        const types = ['circle', 'star', 'spark'];
                        _state.particles.push(new Particle(
                            this.x, this.y, this.def.color,
                            types[Math.floor(Math.random() * types.length)]
                        ));
                    }
                }

                // 파워업 드롭 (확률)
                if (Math.random() < CONFIG.POWERUP_DROP_CHANCE) {
                    const type = CONFIG.POWERUP_TYPES[Math.floor(Math.random() * CONFIG.POWERUP_TYPES.length)];
                    _state.powerUps.push(new PowerUp(this.x, this.y, type));
                }
            }
        };
    }

    function _waveComplete() {
        _state.phase = 'idle';
        const bonus = CONFIG.WAVE_GOLD_BONUS + _state.wave * 10;
        _state.gold += bonus;
        _state.score += _state.wave * 500;
        SoundSystem.playWaveClear();
        UI.toast(`🌸 웨이브 ${_state.wave} 클리어! +✨${bonus} 보너스`, 'success');

        if (_state.wave >= CONFIG.TOTAL_WAVES) {
            setTimeout(() => _gameClear(), 1000);
        } else {
            UI.setWaveBtn(true, `웨이브 ${_state.wave + 1} 시작`);
            UI.showWaveAnnounce(`🌸 웨이브 ${_state.wave} 클리어!`);
        }
    }

    /* ======== 렌더링 ======== */
    function _render() {
        const ctx = Renderer.getContext();
        const canvas = Renderer.getCanvas();

        // 화면 흔들림 적용
        ctx.save();
        if (_screenShake.isActive) {
            ctx.translate(_screenShake.offsetX, _screenShake.offsetY);
        }

        Renderer.clear();

        // 맵
        Renderer.drawMap(CONFIG.MAP_GRID, Pathfinder.getPath());

        // 배치 미리보기
        if (_hoverCell && UI.getSelectedTowerDefId()) {
            const canPlace = _canPlace(_hoverCell.col, _hoverCell.row);
            Renderer.drawPlacementPreview(_hoverCell.col, _hoverCell.row, canPlace);
        }

        // 타워 사거리 미리보기 (선택된 타워)
        const selectedT = UI.getSelectedTower();
        _state.towers.forEach(t => {
            t.drawRange(ctx, t === selectedT);
            t.draw(ctx, t === selectedT);
        });

        // 파워업 아이템
        _state.powerUps.forEach(pu => pu.draw(ctx));

        // 적
        _state.enemies.forEach(e => e.draw(ctx));

        // 투사체
        _state.projectiles.forEach(p => p.draw(ctx));

        // 폭발 링
        _state.explosionRings.forEach(r => r.draw(ctx));

        // 파티클
        _state.particles.forEach(p => p.draw(ctx));

        // 플로팅 텍스트
        _state.floatingTexts.forEach(ft => ft.draw(ctx));

        // 콤보 디스플레이
        _comboDisplay.draw(ctx);

        // 보스 경고
        _state.bossWarnings.forEach(w => w.draw(ctx));

        // 데미지 부스트 표시
        if (_state.damageBoostTimer > 0) {
            ctx.save();
            ctx.globalAlpha = 0.4 + Math.sin(Date.now() * 0.008) * 0.2;
            ctx.font = 'bold 14px sans-serif';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.fillStyle = '#ff4444';
            ctx.shadowColor = '#ff0000';
            ctx.shadowBlur = 10;
            ctx.fillText(`⚡ 데미지 x2 (${Math.ceil(_state.damageBoostTimer)}s)`, 10, 10);
            ctx.restore();
        }

        // 일시정지 오버레이
        if (_state.paused) {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 48px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('⏸ 일시정지', canvas.width / 2, canvas.height / 2);
        }

        ctx.restore(); // 화면 흔들림 해제
    }

    /* ======== 타워 배치 ======== */
    let _hoverCell = null;

    function _registerInputs(canvas, cellSize) {
        // 화면 좌표 → 셀 좌표 변환 (CSS 스케일링 자동 보정)
        function clientToCell(clientX, clientY) {
            const rect = canvas.getBoundingClientRect();
            const col = Math.floor((clientX - rect.left) / rect.width * CONFIG.MAP_GRID[0].length);
            const row = Math.floor((clientY - rect.top) / rect.height * CONFIG.MAP_GRID.length);
            return { col, row };
        }

        // 클릭 좌표를 캔버스 좌표로 변환
        function clientToCanvas(clientX, clientY) {
            const rect = canvas.getBoundingClientRect();
            const x = (clientX - rect.left) / rect.width * canvas.width;
            const y = (clientY - rect.top) / rect.height * canvas.height;
            return { x, y };
        }

        // 셀 클릭/탭 공통 처리 (마우스 & 터치 통합)
        function handleTap(col, row, clientX, clientY) {
            if (!_state) return;

            // 파워업 클릭 체크
            const canvasPos = clientToCanvas(clientX, clientY);
            const clickedPowerUp = _state.powerUps.find(pu => !pu.isDone && pu.isClickable(canvasPos.x, canvasPos.y));
            if (clickedPowerUp) {
                _collectPowerUp(clickedPowerUp);
                return;
            }

            // 기존 타워 선택
            const existing = _state.towers.find(t => t.col === col && t.row === row);
            if (existing) {
                UI.showUpgradePanel(existing, _state.gold);
                return;
            }

            // 배치 모드
            const defId = UI.getSelectedTowerDefId();
            if (!defId) {
                UI.closeUpgrade();
                return;
            }

            if (!_canPlace(col, row)) {
                UI.toast('여기에는 배치할 수 없습니다!', 'error');
                return;
            }

            const def = TOWER_DEFS[defId];
            if (_state.gold < def.cost) {
                UI.toast('마력이 부족합니다!', 'error');
                return;
            }

            _state.gold -= def.cost;
            const tower = new Tower(col, row, defId, cellSize);
            _state.towers.push(tower);
            SoundSystem.resume();
            SoundSystem.playBuild();
            UI.toast(`${def.emoji} ${def.name} 배치 완료!`, 'success');
            UI.pulseHUD('hud-gold');
        }

        // 마우스 이벤트
        canvas.addEventListener('mousemove', e => {
            _hoverCell = clientToCell(e.clientX, e.clientY);
        });

        canvas.addEventListener('mouseleave', () => { _hoverCell = null; });

        canvas.addEventListener('click', e => {
            const { col, row } = clientToCell(e.clientX, e.clientY);
            handleTap(col, row, e.clientX, e.clientY);
        });

        // 터치 이벤트 (모바일 지원)
        canvas.addEventListener('touchmove', e => {
            e.preventDefault(); // 스크롤 방지
            const t = e.touches[0];
            _hoverCell = clientToCell(t.clientX, t.clientY);
        }, { passive: false });

        canvas.addEventListener('touchend', e => {
            e.preventDefault();
            const t = e.changedTouches[0];
            const { col, row } = clientToCell(t.clientX, t.clientY);
            _hoverCell = null;
            handleTap(col, row, t.clientX, t.clientY);
        }, { passive: false });

        canvas.addEventListener('touchcancel', () => { _hoverCell = null; });
    }

    function _canPlace(col, row) {
        if (!_state) return false;
        if (row < 0 || row >= CONFIG.MAP_GRID.length) return false;
        if (col < 0 || col >= CONFIG.MAP_GRID[0].length) return false;
        if (CONFIG.MAP_GRID[row][col] !== 0) return false; // 길 위
        if (Pathfinder.isOnPath(col, row)) return false;
        if (_state.towers.some(t => t.col === col && t.row === row)) return false;
        return true;
    }

    /* ======== 파워업 수집 ======== */
    function _collectPowerUp(powerUp) {
        powerUp.collect();
        SoundSystem.playPowerUp();

        switch (powerUp.type) {
            case 'gold':
                const goldAmount = CONFIG.POWERUP_VALUES.gold;
                _state.gold += goldAmount;
                _state.floatingTexts.push(new FloatingText(
                    powerUp.x, powerUp.y, `+${goldAmount}💰`, '#ffd700', 16, true
                ));
                UI.toast(`💰 마력 +${goldAmount}!`, 'success');
                break;
            case 'heal':
                const healAmount = CONFIG.POWERUP_VALUES.heal;
                _state.lives = Math.min(_state.lives + healAmount, CONFIG.STARTING_LIVES);
                _state.floatingTexts.push(new FloatingText(
                    powerUp.x, powerUp.y, `+${healAmount}💖`, '#2ecc71', 16, true
                ));
                UI.toast(`💖 성채 체력 +${healAmount}!`, 'success');
                break;
            case 'damage_boost':
                const duration = CONFIG.POWERUP_VALUES.damage_boost;
                _state.damageBoostTimer = duration;
                _state.towers.forEach(t => { t._damageBoost = 1.0; }); // 2배 데미지
                _state.floatingTexts.push(new FloatingText(
                    powerUp.x, powerUp.y, `⚡x2 DMG!`, '#ff4444', 16, true
                ));
                UI.toast(`⚡ ${duration}초간 데미지 2배!`, 'success');
                break;
        }

        // 수집 이펙트
        for (let i = 0; i < 10; i++) {
            const p = new Particle(powerUp.x, powerUp.y, '#ffd700', 'star');
            p.vx = (Math.random() - 0.5) * 6;
            p.vy = (Math.random() - 0.5) * 6 - 2;
            p.size = Math.random() * 5 + 3;
            _state.particles.push(p);
        }

        UI.pulseHUD('hud-gold');
    }

    /* ======== 타워 강화/매각 ======== */
    function upgradeTower() {
        const tower = UI.getSelectedTower();
        if (!tower || !_state) return;
        const cost = tower.upgradeCost;
        if (!cost || _state.gold < cost) {
            UI.toast('마력이 부족합니다!', 'error');
            return;
        }
        _state.gold -= cost;
        tower.upgrade();
        SoundSystem.playUpgrade();
        UI.toast(`⬆️ ${tower.def.name} Lv.${tower.level} 강화!`, 'success');
        UI.showUpgradePanel(tower, _state.gold);
    }

    function sellTower() {
        const tower = UI.getSelectedTower();
        if (!tower || !_state) return;
        const val = tower.sellValue;
        _state.gold += val;
        _state.towers = _state.towers.filter(t => t !== tower);
        SoundSystem.playSell();
        UI.closeUpgrade();
        UI.toast(`💰 ${tower.def.name} 매각 +✨${val}`, 'info');
    }

    /* ======== 컨트롤 ======== */
    function togglePause() {
        if (!_state) return;
        _state.paused = !_state.paused;
        document.getElementById('btn-pause').textContent = _state.paused ? '▶' : '⏸';
    }

    function toggleSpeed() {
        if (!_state) return;
        _state.speed = _state.speed === 1 ? 2 : _state.speed === 2 ? 3 : 1;
        UI.updateHUD(_state);
    }

    /* ======== 게임 종료 ======== */
    function _gameOver() {
        stopGame();
        SoundSystem.stopMusic();
        SoundSystem.playGameOver();
        UI.saveRecord(_state);
        setTimeout(() => UI.showGameOver(_state), 500);
    }

    function _gameClear() {
        stopGame();
        SoundSystem.stopMusic();
        SoundSystem.playGameClear();
        UI.saveRecord(_state);
        UI.showGameClear(_state);
    }

    /* ======== 벚꽃 파티클 ======== */
    function _initSakura() {
        const container = document.getElementById('sakura-container');
        container.innerHTML = '';
        for (let i = 0; i < 25; i++) {
            const petal = document.createElement('div');
            petal.className = 'sakura-petal';
            petal.style.left = `${Math.random() * 100}%`;
            petal.style.animationDuration = `${Math.random() * 6 + 5}s`;
            petal.style.animationDelay = `${Math.random() * 8}s`;
            petal.style.transform = `scale(${Math.random() * 0.7 + 0.5})`;
            container.appendChild(petal);
        }
    }

    function toggleBgm() {
        const on = SoundSystem.toggleMusic();
        const btn = document.getElementById('btn-bgm');
        if (btn) {
            btn.textContent = on ? '♪' : '♪✕';
            btn.classList.toggle('sound-active', on);
        }
    }

    function toggleSfx() {
        const on = SoundSystem.toggleSfx();
        const btn = document.getElementById('btn-sfx');
        if (btn) {
            btn.textContent = on ? '🔔' : '🔕';
            btn.classList.toggle('sound-active', on);
        }
    }

    return {
        startGame, stopGame, startWave,
        upgradeTower, sellTower,
        togglePause, toggleSpeed,
        toggleBgm, toggleSfx,
    };
})();

// 메인 메뉴 벚꽃 초기화
window.addEventListener('DOMContentLoaded', () => {
    const container = document.getElementById('sakura-container');
    for (let i = 0; i < 30; i++) {
        const petal = document.createElement('div');
        petal.className = 'sakura-petal';
        petal.style.left = `${Math.random() * 100}%`;
        petal.style.animationDuration = `${Math.random() * 7 + 5}s`;
        petal.style.animationDelay = `${Math.random() * 10}s`;
        petal.style.width = `${Math.random() * 10 + 6}px`;
        petal.style.height = `${Math.random() * 10 + 6}px`;
        container.appendChild(petal);
    }
});
