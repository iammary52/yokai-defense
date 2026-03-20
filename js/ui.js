/* =============================================
   ui.js - UI 관리 모듈
   ============================================= */
'use strict';

const UI = (() => {
    let _selectedTowerId = null;  // 선택된 타워 카드 ID
    let _selectedTower = null;  // 클릭된 배치된 타워 객체
    let _confirmCallback = null; // 커스텀 확인 다이얼로그 콜백

    /* ---- 화면 전환 ---- */
    function showScreen(id) {
        document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
        const el = document.getElementById(id);
        if (el) el.classList.add('active');
    }

    function goToMenu() {
        showScreen('main-menu');
        _selectedTowerId = null;
        _selectedTower = null;
    }

    function confirmMenu() {
        _showConfirm('메인 메뉴로 돌아가시겠어요?\n현재 진행상황은 저장되지 않습니다.', ok => {
            if (ok) {
                Game.stopGame();
                goToMenu();
            }
        });
    }

    function _showConfirm(message, callback) {
        _confirmCallback = callback;
        document.getElementById('confirm-message').textContent = message;
        document.getElementById('confirm-modal').classList.remove('hidden');
    }

    function resolveConfirm(result) {
        document.getElementById('confirm-modal').classList.add('hidden');
        if (_confirmCallback) {
            const cb = _confirmCallback;
            _confirmCallback = null;
            cb(result);
        }
    }

    /* ---- HUD 업데이트 ---- */
    function updateHUD(state) {
        setText('lives-val', state.lives);
        setText('gold-val', state.gold);
        setText('wave-val', `${state.wave} / ${CONFIG.TOTAL_WAVES}`);
        setText('score-val', state.score.toLocaleString());
        setText('speed-val', state.speed);

        // 목숨 색상
        const livesEl = document.getElementById('hud-lives');
        livesEl.style.borderColor = state.lives <= 5 ? '#e74c3c' :
            state.lives <= 10 ? '#fd9644' : 'transparent';
    }

    function pulseHUD(id) {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.remove('pulse');
        void el.offsetWidth; // reflow
        el.classList.add('pulse');
    }

    /* ---- 타워 패널 ---- */
    function buildTowerShop() {
        const shop = document.getElementById('tower-shop');
        shop.innerHTML = '';
        Object.values(TOWER_DEFS).forEach(def => {
            const card = document.createElement('div');
            card.className = 'tower-card';
            card.id = `tower-card-${def.id}`;
            card.style.setProperty('--tower-color', def.color);
            card.dataset.towerId = def.id;

            card.innerHTML = `
        <img class="tower-card-img" src="${def.image}" alt="${def.name}"
             onerror="this.style.display='none';this.nextElementSibling.style.display='block'">
        <div class="tower-card-emoji" style="display:none">${def.emoji}</div>
        <div class="tower-card-name">${def.name}<br><small style="color:#a08fa0;font-size:0.65rem">${def.nameFull}</small></div>
        <div class="tower-card-cost">✨ ${def.cost}</div>
      `;

            card.addEventListener('click', () => {
                selectTowerCard(def.id);
            });
            shop.appendChild(card);
        });
    }

    function selectTowerCard(defId) {
        _selectedTowerId = defId;
        _selectedTower = null;
        closeUpgrade();

        document.querySelectorAll('.tower-card').forEach(c => c.classList.remove('selected'));
        const card = document.getElementById(`tower-card-${defId}`);
        if (card) card.classList.add('selected');

        toast(`${TOWER_DEFS[defId].name} 선택 - 맵을 클릭해 배치하세요!`);
    }

    function deselectTowerCard() {
        _selectedTowerId = null;
        document.querySelectorAll('.tower-card').forEach(c => c.classList.remove('selected'));
    }

    function getSelectedTowerDefId() { return _selectedTowerId; }

    function updateTowerCardAffordability(gold) {
        Object.values(TOWER_DEFS).forEach(def => {
            const card = document.getElementById(`tower-card-${def.id}`);
            if (!card) return;
            card.classList.toggle('too-expensive', def.cost > gold);
            card.classList.toggle('affordable', def.cost <= gold);
        });
    }

    /* ---- 강화 패널 ---- */
    function showUpgradePanel(tower, gold) {
        _selectedTower = tower;
        deselectTowerCard();

        document.getElementById('upgrade-panel').classList.remove('hidden');
        document.getElementById('upgrade-tower-name').textContent =
            `${tower.def.emoji} ${tower.def.name} Lv.${tower.level}`;

        const stats = tower.stats;
        document.getElementById('upgrade-stats').innerHTML = `
      <div class="stat-row"><span class="stat-label">공격력</span><span class="stat-value">${stats.damage}</span></div>
      <div class="stat-row"><span class="stat-label">사정거리</span><span class="stat-value">${stats.range}</span></div>
      <div class="stat-row"><span class="stat-label">공격속도</span><span class="stat-value">${stats.fireRate.toFixed(1)}/s</span></div>
      <div class="stat-row"><span class="stat-label">감속</span><span class="stat-value">${stats.slow ? Math.round(stats.slow * 100) + '%' : '-'}</span></div>
      ${stats.aoe ? `<div class="stat-row"><span class="stat-label">광역</span><span class="stat-value">${stats.aoe}px</span></div>` : ''}
      ${stats.multiShot > 1 ? `<div class="stat-row"><span class="stat-label">다중샷</span><span class="stat-value">${stats.multiShot}발</span></div>` : ''}
      ${stats.buff ? `<div class="stat-row"><span class="stat-label">버프</span><span class="stat-value">+${Math.round(stats.buff * 100)}%</span></div>` : ''}
    `;

        const cost = tower.upgradeCost;
        const upgradeBtn = document.getElementById('btn-upgrade');
        if (cost && tower.level < tower.def.maxLevel) {
            upgradeBtn.disabled = gold < cost;
            document.getElementById('upgrade-cost').textContent = ` ✨${cost}`;
            upgradeBtn.style.opacity = gold < cost ? '0.5' : '1';
        } else {
            upgradeBtn.disabled = true;
            document.getElementById('upgrade-cost').textContent = ' MAX';
        }

        document.getElementById('sell-val').textContent = ` ✨${tower.sellValue}`;
    }

    function closeUpgrade() {
        _selectedTower = null;
        document.getElementById('upgrade-panel').classList.add('hidden');
    }

    function getSelectedTower() { return _selectedTower; }

    /* ---- 웨이브 버튼 ---- */
    function setWaveBtn(enabled, text) {
        const btn = document.getElementById('btn-next-wave');
        btn.disabled = !enabled;
        if (text) btn.querySelector('span').textContent = text;
    }

    function showWaveAnnounce(text, duration = 2000) {
        const el = document.getElementById('wave-announce');
        el.textContent = text;
        el.classList.remove('hidden');
        setTimeout(() => el.classList.add('hidden'), duration);
    }

    /* ---- 게임 오버 / 클리어 ---- */
    function showGameOver(state) {
        document.getElementById('gameover-msg').textContent =
            `${state.wave}웨이브에서 ${state.lives}채로 함락되었습니다.`;
        document.getElementById('go-stats').innerHTML = _buildStatHTML(state);
        showScreen('game-over-screen');
    }

    function showGameClear(state) {
        document.getElementById('clear-stats').innerHTML = _buildStatHTML(state);
        showScreen('game-clear-screen');
    }

    function _buildStatHTML(state) {
        return `
      <div class="stat-box"><div class="stat-box-label">최종 점수</div><div class="stat-box-value">${state.score.toLocaleString()}</div></div>
      <div class="stat-box"><div class="stat-box-label">도달 웨이브</div><div class="stat-box-value">${state.wave}/${CONFIG.TOTAL_WAVES}</div></div>
      <div class="stat-box"><div class="stat-box-label">처치한 요괴</div><div class="stat-box-value">${state.totalKills}</div></div>
      <div class="stat-box"><div class="stat-box-label">남은 마력</div><div class="stat-box-value">✨ ${state.gold}</div></div>
    `;
    }

    /* ---- 모달 ---- */
    function showHowTo() {
        document.getElementById('howto-modal').classList.remove('hidden');
    }

    function showRecords() {
        const modal = document.getElementById('records-modal');
        const body = document.getElementById('records-body');
        const records = JSON.parse(localStorage.getItem('yokai-records') || '[]');

        if (records.length === 0) {
            body.innerHTML = '<p style="color:var(--color-text-dim);text-align:center;padding:2rem">아직 기록이 없습니다. 게임을 플레이해보세요!</p>';
        } else {
            body.innerHTML = records.slice(0, 10).map((r, i) => `
        <div class="record-item">
          <span class="record-rank">${['🥇', '🥈', '🥉'][i] || `${i + 1}.`}</span>
          <div>
            <div class="record-score">${r.score.toLocaleString()}점</div>
            <div style="font-size:0.7rem;color:var(--color-text-dim)">웨이브 ${r.wave} · 처치 ${r.kills}</div>
          </div>
          <span class="record-date">${r.date}</span>
        </div>
      `).join('');
        }

        modal.classList.remove('hidden');
    }

    function saveRecord(state) {
        const records = JSON.parse(localStorage.getItem('yokai-records') || '[]');
        records.push({
            score: state.score,
            wave: state.wave,
            kills: state.totalKills,
            date: new Date().toLocaleDateString('ko-KR'),
        });
        records.sort((a, b) => b.score - a.score);
        localStorage.setItem('yokai-records', JSON.stringify(records.slice(0, 20)));
    }

    function closeModal(id) {
        document.getElementById(id).classList.add('hidden');
    }

    /* ---- 토스트 알림 ---- */
    function toast(msg, type = '') {
        const container = document.getElementById('toast-container');
        const el = document.createElement('div');
        el.className = `toast ${type}`;
        el.textContent = msg;
        container.appendChild(el);
        setTimeout(() => el.remove(), 2300);
    }

    /* ---- 유틸 ---- */
    function setText(id, val) {
        const el = document.getElementById(id);
        if (el) el.textContent = val;
    }

    return {
        showScreen, goToMenu, confirmMenu, resolveConfirm,
        updateHUD, pulseHUD,
        buildTowerShop, selectTowerCard, deselectTowerCard,
        getSelectedTowerDefId, updateTowerCardAffordability,
        showUpgradePanel, closeUpgrade, getSelectedTower,
        setWaveBtn, showWaveAnnounce,
        showGameOver, showGameClear, saveRecord,
        showHowTo, showRecords, closeModal,
        toast,
    };
})();
