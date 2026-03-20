/**
 * sound.js – 요괴수호 Web Audio API 사운드 시스템
 * 일본풍 5음계(펜타토닉) 배경음악과 게임 효과음을 프로그래밍으로 생성합니다.
 */
'use strict';

const SoundSystem = (() => {
    let _ctx = null;
    let _masterGain = null;
    let _musicGain = null;
    let _sfxGain = null;

    let _musicEnabled = true;
    let _sfxEnabled = true;
    let _musicTimeout = null;

    // 발사음 스로틀링 (타입별 마지막 재생 ms)
    const _lastShoot = {};
    const SHOOT_COOLDOWN = 150;

    /* ─── 초기화 ─── */
    function init() {
        try {
            _ctx = new (window.AudioContext || window.webkitAudioContext)();

            _masterGain = _ctx.createGain();
            _masterGain.gain.value = 1.0;
            _masterGain.connect(_ctx.destination);

            _musicGain = _ctx.createGain();
            _musicGain.gain.value = 0.25;
            _musicGain.connect(_masterGain);

            _sfxGain = _ctx.createGain();
            _sfxGain.gain.value = 0.6;
            _sfxGain.connect(_masterGain);

            return true;
        } catch (e) {
            console.warn('Web Audio API를 지원하지 않습니다.');
            return false;
        }
    }

    function resume() {
        if (_ctx && _ctx.state === 'suspended') _ctx.resume();
    }

    /* ─── 헬퍼 ─── */
    function _osc(freq, type, startTime, duration, gain, target = 'sfx') {
        if (!_ctx) return;
        const dest = target === 'sfx' ? _sfxGain : _musicGain;
        const osc = _ctx.createOscillator();
        const g = _ctx.createGain();
        osc.connect(g);
        g.connect(dest);
        osc.type = type;
        osc.frequency.setValueAtTime(freq, startTime);
        g.gain.setValueAtTime(gain, startTime);
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
        osc.start(startTime);
        osc.stop(startTime + duration + 0.02);
    }

    function _noise(duration, filterFreq, filterType, gain, delay = 0, target = 'sfx') {
        if (!_ctx) return;
        const sr = _ctx.sampleRate;
        const size = Math.ceil(sr * duration);
        const buf = _ctx.createBuffer(1, size, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < size; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (size * 0.35));
        }
        const src = _ctx.createBufferSource();
        src.buffer = buf;
        const f = _ctx.createBiquadFilter();
        f.type = filterType;
        f.frequency.value = filterFreq;
        const g = _ctx.createGain();
        g.gain.value = gain;
        src.connect(f);
        f.connect(g);
        g.connect(target === 'sfx' ? _sfxGain : _musicGain);
        src.start(_ctx.currentTime + delay);
    }

    function _throttle(key) {
        const now = Date.now();
        if (_lastShoot[key] && now - _lastShoot[key] < SHOOT_COOLDOWN) return false;
        _lastShoot[key] = now;
        return true;
    }

    /* ─── 효과음 ─── */

    // 미코 – 신성한 방울소리
    function playMikoShoot() {
        if (!_ctx || !_sfxEnabled || !_throttle('miko')) return;
        const t = _ctx.currentTime;
        _osc(1760, 'sine', t, 0.12, 0.5);
        _osc(2093, 'sine', t + 0.05, 0.10, 0.35);
    }

    // 사무라이 – 칼 베기
    function playSamuraiShoot() {
        if (!_ctx || !_sfxEnabled || !_throttle('samurai')) return;
        _noise(0.12, 1200, 'highpass', 0.5);
        const t = _ctx.currentTime;
        _osc(220, 'sawtooth', t, 0.08, 0.3);
    }

    // 닌자 – 표창
    function playNinjaShoot() {
        if (!_ctx || !_sfxEnabled || !_throttle('ninja')) return;
        const t = _ctx.currentTime;
        _osc(1400, 'sawtooth', t, 0.05, 0.35);
        _osc(1000, 'sawtooth', t + 0.03, 0.04, 0.2);
    }

    // 음양사 – 주술 방출
    function playOnmyojiShoot() {
        if (!_ctx || !_sfxEnabled || !_throttle('onmyoji')) return;
        const t = _ctx.currentTime;
        _osc(523, 'sine', t, 0.08, 0.4);
        _osc(659, 'sine', t + 0.04, 0.07, 0.4);
        _osc(784, 'sine', t + 0.08, 0.06, 0.35);
    }

    // 키츠네 – 여우불 소리 (신비로운 종소리)
    function playKitsuneShoot() {
        if (!_ctx || !_sfxEnabled || !_throttle('kitsune')) return;
        const t = _ctx.currentTime;
        _osc(1047, 'sine', t, 0.1, 0.35);
        _osc(1319, 'sine', t + 0.03, 0.08, 0.3);
        _osc(1568, 'sine', t + 0.06, 0.06, 0.25);
    }

    // 적(요괴) 사망 – 요기 소멸음
    function playEnemyDeath() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        _noise(0.2, 600, 'bandpass', 0.35);
        _osc(440, 'sine', t, 0.05, 0.3);
        _osc(330, 'sine', t + 0.05, 0.08, 0.25);
    }

    // 적 탈출 – 경보
    function playAlert() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        _osc(740, 'square', t, 0.1, 0.55);
        _osc(554, 'square', t + 0.12, 0.1, 0.5);
        _osc(740, 'square', t + 0.24, 0.14, 0.55);
    }

    // 웨이브 시작 – 타이코(태고) 북소리
    function playWaveStart() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        _noise(0.3, 100, 'lowpass', 0.9);
        _osc(80, 'sine', t, 0.3, 0.7);
        _noise(0.25, 100, 'lowpass', 0.7, 0.35);
        _osc(80, 'sine', t + 0.35, 0.25, 0.6);
    }

    // 웨이브 클리어 – 승리 플루트
    function playWaveClear() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        [523, 659, 784, 1047, 1319].forEach((f, i) => {
            _osc(f, 'sine', t + i * 0.14, 0.22, 0.5);
        });
    }

    // 타워 배치
    function playBuild() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        _osc(880, 'sine', t, 0.08, 0.4);
        _osc(1046, 'sine', t + 0.09, 0.08, 0.4);
        _osc(1319, 'sine', t + 0.18, 0.1, 0.45);
    }

    // 업그레이드 – 상승 아르페지오
    function playUpgrade() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        [440, 554, 659, 880, 1108].forEach((f, i) => {
            _osc(f, 'sine', t + i * 0.08, 0.12, 0.45);
        });
    }

    // 매각 – 하강음
    function playSell() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        _osc(659, 'sine', t, 0.09, 0.4);
        _osc(523, 'sine', t + 0.1, 0.12, 0.4);
        _osc(392, 'sine', t + 0.22, 0.14, 0.35);
    }

    // 게임 오버 – 장중한 하강
    function playGameOver() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        [440, 349, 261, 174].forEach((f, i) => {
            _osc(f, 'sine', t + i * 0.38, 0.45, 0.6);
        });
        _noise(1.8, 120, 'lowpass', 0.4, 0.1);
    }

    // 게임 클리어 – 축하 음악
    function playGameClear() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        const seq = [523, 659, 784, 1047, 784, 880, 1047, 1319, 1047, 1319, 1047, 784];
        seq.forEach((f, i) => {
            _osc(f, 'sine', t + i * 0.16, 0.22, 0.55);
        });
    }

    // 보스 경고 – 불길한 울림
    function playBossWarning() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        _noise(0.5, 80, 'lowpass', 1.0);
        _osc(55, 'sine', t, 0.5, 0.8);
        _osc(55, 'sine', t + 0.6, 0.4, 0.7);
        _osc(82, 'sine', t + 1.1, 0.5, 0.6);
        // 경고 벨
        _osc(440, 'square', t + 0.2, 0.15, 0.4);
        _osc(440, 'square', t + 0.5, 0.15, 0.4);
        _osc(440, 'square', t + 0.8, 0.15, 0.4);
    }

    // 보스 처치 – 강렬한 폭발 + 승리
    function playBossDefeat() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        _noise(0.5, 200, 'lowpass', 0.9);
        _osc(110, 'sine', t, 0.3, 0.7);
        // 승리 음
        [659, 784, 1047, 1319].forEach((f, i) => {
            _osc(f, 'sine', t + 0.3 + i * 0.12, 0.18, 0.5);
        });
    }

    // 파워업 수집 – 반짝이는 상승음
    function playPowerUp() {
        if (!_ctx || !_sfxEnabled) return;
        const t = _ctx.currentTime;
        [1047, 1319, 1568, 2093].forEach((f, i) => {
            _osc(f, 'sine', t + i * 0.06, 0.1, 0.4);
        });
        _osc(2093, 'sine', t + 0.24, 0.15, 0.5);
    }

    /* ─── 배경음악 (일본풍 펜타토닉) ─── */

    const PENTATONIC = [220, 247, 294, 330, 392, 440, 494, 587, 659, 784, 880];

    function startMusic() {
        if (!_ctx || !_musicEnabled) return;
        resume();
        _scheduleMusicLoop();
    }

    function stopMusic() {
        if (_musicTimeout) {
            clearTimeout(_musicTimeout);
            _musicTimeout = null;
        }
    }

    function _scheduleMusicLoop() {
        if (!_ctx || !_musicEnabled) return;
        const bpm = 76;
        const beat = 60 / bpm;
        const bars = 8;
        const loopDur = beat * 4 * bars;

        _playMusicLoop(beat);
        _musicTimeout = setTimeout(_scheduleMusicLoop, (loopDur - 0.08) * 1000);
    }

    function _playMusicLoop(beat) {
        if (!_ctx) return;
        const t = _ctx.currentTime;

        // ─ 타이코 박자 ─
        for (let i = 0; i < 32; i++) {
            const bt = t + beat * i * 0.5;
            if (i % 8 === 0) _drumBeat(bt, 60, 0.22, 0.28);
            if (i % 8 === 4) _drumBeat(bt, 150, 0.1, 0.18);
            if (i % 4 === 2) _drumBeat(bt, 6000, 0.022, 0.06);
        }

        // ─ 베이스 ─
        const bassSeq = [
            110, 0, 110, 0, 98, 0, 110, 0,
            110, 0, 110, 0, 130, 0, 110, 0,
            110, 0, 147, 0, 130, 0, 110, 0,
            110, 0, 98,  0, 110, 0, 0,   0,
        ];
        bassSeq.forEach((f, i) => {
            if (f === 0) return;
            _oscMusic(f, 'sine', beat * i * 0.5, beat * 0.8, 0.18, [120, 'lowpass']);
        });

        // ─ 샤쿠하치 멜로디 ─
        const melody = [
            440, 0,   494, 0,   587, 494, 0,   440,
            0,   440, 494, 0,   659, 0,   587, 0,
            440, 0,   392, 440, 494, 0,   440, 0,
            330, 392, 440, 0,   392, 0,   330, 0,

            440, 0,   494, 587, 659, 0,   587, 494,
            440, 0,   494, 0,   587, 659, 784, 0,
            659, 587, 494, 0,   440, 494, 587, 0,
            494, 0,   440, 0,   392, 330, 294, 0,
        ];
        melody.forEach((f, i) => {
            if (f === 0) return;
            _oscMusic(f, 'triangle', beat * i * 0.5, beat * 0.55, 0.13, [3000, 'lowpass']);
        });

        // ─ 코토 화음 ─
        const chordBars = [
            [220, 294, 392], [220, 294, 392], [196, 261, 349], [220, 294, 392],
            [247, 330, 440], [247, 330, 440], [220, 294, 392], [220, 294, 392],
        ];
        chordBars.forEach((chord, bar) => {
            chord.forEach((f, ci) => {
                _oscMusic(f, 'sine', beat * (bar * 4 + ci * 0.04), beat * 3.5, 0.06, [800, 'lowpass']);
            });
        });
    }

    function _oscMusic(freq, type, delayS, dur, gain, [filterFreq, filterType] = []) {
        if (!_ctx) return;
        const t = _ctx.currentTime + delayS;
        const osc = _ctx.createOscillator();
        const g = _ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        if (filterFreq) {
            const f = _ctx.createBiquadFilter();
            f.type = filterType;
            f.frequency.value = filterFreq;
            osc.connect(f);
            f.connect(g);
        } else {
            osc.connect(g);
        }
        g.connect(_musicGain);
        osc.start(t);
        osc.stop(t + dur + 0.02);
    }

    function _drumBeat(startTime, filterFreq, gain, duration) {
        if (!_ctx) return;
        const sr = _ctx.sampleRate;
        const size = Math.ceil(sr * duration);
        const buf = _ctx.createBuffer(1, size, sr);
        const data = buf.getChannelData(0);
        const tau = size * (filterFreq < 500 ? 0.25 : 0.06);
        for (let i = 0; i < size; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / tau);
        }
        const src = _ctx.createBufferSource();
        src.buffer = buf;
        const f = _ctx.createBiquadFilter();
        f.type = filterFreq < 500 ? 'lowpass' : 'highpass';
        f.frequency.value = filterFreq;
        const g = _ctx.createGain();
        g.gain.value = gain;
        src.connect(f);
        f.connect(g);
        g.connect(_musicGain);
        src.start(startTime);
    }

    /* ─── 토글 ─── */
    function toggleMusic() {
        _musicEnabled = !_musicEnabled;
        if (_musicEnabled) {
            startMusic();
        } else {
            stopMusic();
        }
        return _musicEnabled;
    }

    function toggleSfx() {
        _sfxEnabled = !_sfxEnabled;
        return _sfxEnabled;
    }

    function isMusicOn() { return _musicEnabled; }
    function isSfxOn() { return _sfxEnabled; }

    return {
        init, resume,
        playMikoShoot, playSamuraiShoot, playNinjaShoot, playOnmyojiShoot,
        playKitsuneShoot,
        playEnemyDeath, playAlert, playWaveStart, playWaveClear,
        playBuild, playUpgrade, playSell, playGameOver, playGameClear,
        playBossWarning, playBossDefeat, playPowerUp,
        startMusic, stopMusic,
        toggleMusic, toggleSfx,
        isMusicOn, isSfxOn,
    };
})();
