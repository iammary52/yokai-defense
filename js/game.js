/* =============================================
   game.js - 메인 게임 루프 & 상태 관리
   ============================================= */
'use strict';

const Game = (() => {
    /* ======== 상태 ======== */
    let _state = null;
    let _lastTime = 0;
    let _rafId = null;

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
        // 모바일에서 더 작은 최소 셀 크기 허용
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

            // 웨이브 스폰 상태
            _spawnQueue: [],
            _spawnTimer: 0,
            _enemiesLeft: 0,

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

        // 죽은 적 제거 (보상 지급)
        const before = _state.enemies.length;
        _state.enemies = _state.enemies.filter(e => !e.isDead);

        // 적 처치 보상 - 파괴된 적 추적을 위해 별도 처리
        // (실제 처치는 Enemy.takeDamage에서 isDead set, 여기서 정리)

        // 타워 공격
        _state.towers.forEach(t => {
            const projs = t.update(dt, _state.enemies);
            _state.projectiles.push(...projs);
        });

        // 투사체 이동
        _state.projectiles.forEach(p => p.update(dt, _state.enemies));
        _state.projectiles = _state.projectiles.filter(p => !p.isDone);

        // 파티클
        _state.particles.forEach(p => p.update(dt));
        _state.particles = _state.particles.filter(p => !p.isDone);

        // 적 처치 보상 처리 (적 제거 전 체크)
        // isDead이면서 isReached가 아닌 경우 = 처치
        // 이미 enemies 배열에서 제거됐으므로 위 filter에서 처리 불가
        // → 별도 배열로 관리하거나 처치 이벤트 방식
        // 현재 구현: takeDamage에서 파티클/보상 직접 처리 불가 → 아래 방식으로 처리

        // 파티클 생성 (처치된 적)
        // ※ enemies 배열 정리 전에 처치 확인 필요 → 구조 변경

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
            origTakeDamage(amount);
            if (this.isDead && !this.isReached) {
                // 보상
                _state.gold += this.reward;
                _state.score += this.reward * 10;
                _state.totalKills++;
                UI.pulseHUD('hud-gold');
                SoundSystem.playEnemyDeath();

                // 파티클
                for (let i = 0; i < 8; i++) {
                    _state.particles.push(new Particle(this.x, this.y, this.def.color));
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

        // 적
        _state.enemies.forEach(e => e.draw(ctx));

        // 투사체
        _state.projectiles.forEach(p => p.draw(ctx));

        // 파티클
        _state.particles.forEach(p => p.draw(ctx));

        // 일시정지 오버레이
        if (_state.paused) {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(0, 0, Renderer.getCanvas().width, Renderer.getCanvas().height);
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 48px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('⏸ 일시정지', Renderer.getCanvas().width / 2, Renderer.getCanvas().height / 2);
        }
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

        // 셀 클릭/탭 공통 처리 (마우스 & 터치 통합)
        function handleTap(col, row) {
            if (!_state) return;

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
            handleTap(col, row);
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
            handleTap(col, row);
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
