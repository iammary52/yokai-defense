/* =============================================
   renderer.js - 캔버스 렌더링 모듈
   ============================================= */
'use strict';

const Renderer = (() => {
    let _canvas, _ctx;
    let _bgImage = null;
    let _cellSize = 60;
    let _cols = 0, _rows = 0;

    function init(canvas) {
        _canvas = canvas;
        _ctx = canvas.getContext('2d');

        // 배경 이미지 로드
        const bg = new Image();
        bg.src = 'assets/background.png';
        bg.onload = () => { _bgImage = bg; };
    }

    function resize(w, h, cellSize) {
        _canvas.width = w;
        _canvas.height = h;
        _cellSize = cellSize;
        _cols = Math.floor(w / cellSize);
        _rows = Math.floor(h / cellSize);
    }

    function clear() {
        _ctx.clearRect(0, 0, _canvas.width, _canvas.height);
    }

    /** 맵 배경 + 격자 + 경로 그리기 */
    function drawMap(grid, path) {
        const ctx = _ctx;
        const cs = _cellSize;

        // 배경
        if (_bgImage) {
            ctx.drawImage(_bgImage, 0, 0, _canvas.width, _canvas.height);
            ctx.fillStyle = 'rgba(5, 1, 14, 0.45)';
            ctx.fillRect(0, 0, _canvas.width, _canvas.height);
        } else {
            ctx.fillStyle = '#0d0a1a';
            ctx.fillRect(0, 0, _canvas.width, _canvas.height);
        }

        // 격자 그리드
        ctx.strokeStyle = 'rgba(255,183,197,0.08)';
        ctx.lineWidth = 0.5;
        for (let c = 0; c <= _cols; c++) {
            ctx.beginPath();
            ctx.moveTo(c * cs, 0);
            ctx.lineTo(c * cs, _canvas.height);
            ctx.stroke();
        }
        for (let r = 0; r <= _rows; r++) {
            ctx.beginPath();
            ctx.moveTo(0, r * cs);
            ctx.lineTo(_canvas.width, r * cs);
            ctx.stroke();
        }

        // 배치 가능 타일 강조
        for (let r = 0; r < grid.length; r++) {
            for (let c = 0; c < grid[r].length; c++) {
                if (c >= _cols || r >= _rows) continue;
                if (grid[r][c] === 0) {
                    ctx.fillStyle = 'rgba(255,255,255,0.02)';
                    ctx.fillRect(c * cs + 1, r * cs + 1, cs - 2, cs - 2);
                }
            }
        }

        // 경로 그리기
        _drawPath(path, grid);

        // 시작/끝 표시
        _drawStartEnd(grid);
    }

    function _drawPath(path, grid) {
        const ctx = _ctx;
        const cs = _cellSize;
        if (path.length < 2) return;

        // 경로 타일 배경
        for (let r = 0; r < grid.length; r++) {
            for (let c = 0; c < grid[r].length; c++) {
                if (c >= _cols || r >= _rows) continue;
                const v = grid[r][c];
                if (v === 1 || v === 2 || v === 3) {
                    // 흙길 패턴
                    ctx.fillStyle = 'rgba(120, 80, 40, 0.35)';
                    ctx.fillRect(c * cs + 1, r * cs + 1, cs - 2, cs - 2);

                    // 불규칙 텍스처 점들
                    ctx.fillStyle = 'rgba(160,110,60,0.15)';
                    for (let i = 0; i < 6; i++) {
                        const px = c * cs + (((c * 7 + r * 3 + i * 11) % (cs - 8)) + 4);
                        const py = r * cs + (((r * 5 + c * 2 + i * 7) % (cs - 8)) + 4);
                        ctx.fillRect(px, py, 2, 2);
                    }
                }
            }
        }

        // 경로 라인
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(path[0].x, path[0].y);
        for (let i = 1; i < path.length; i++) {
            ctx.lineTo(path[i].x, path[i].y);
        }
        ctx.strokeStyle = 'rgba(255, 200, 100, 0.25)';
        ctx.lineWidth = cs * 0.3;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();

        // 화살표 방향 표시
        for (let i = 0; i < path.length - 1; i++) {
            const mx = (path[i].x + path[i + 1].x) / 2;
            const my = (path[i].y + path[i + 1].y) / 2;
            const angle = Math.atan2(path[i + 1].y - path[i].y, path[i + 1].x - path[i].x);
            ctx.save();
            ctx.translate(mx, my);
            ctx.rotate(angle);
            ctx.fillStyle = 'rgba(255,200,100,0.3)';
            ctx.font = `${cs * 0.35}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('▶', 0, 0);
            ctx.restore();
        }
    }

    function _drawStartEnd(grid) {
        const ctx = _ctx;
        const cs = _cellSize;
        for (let r = 0; r < grid.length; r++) {
            for (let c = 0; c < grid[r].length; c++) {
                if (c >= _cols || r >= _rows) continue;
                if (grid[r][c] === 2) {
                    ctx.save();
                    ctx.fillStyle = 'rgba(46,204,113,0.3)';
                    ctx.fillRect(c * cs, r * cs, cs, cs);
                    ctx.font = `${cs * 0.5}px serif`;
                    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                    ctx.fillText('⛩', c * cs + cs / 2, r * cs + cs / 2);
                    ctx.restore();
                } else if (grid[r][c] === 3) {
                    ctx.save();
                    ctx.fillStyle = 'rgba(231,76,60,0.3)';
                    ctx.fillRect(c * cs, r * cs, cs, cs);
                    ctx.font = `${cs * 0.5}px serif`;
                    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                    ctx.fillText('🏯', c * cs + cs / 2, r * cs + cs / 2);
                    ctx.restore();
                }
            }
        }
    }

    /** 배치 미리보기 타일 */
    function drawPlacementPreview(col, row, canPlace) {
        const ctx = _ctx;
        const cs = _cellSize;
        ctx.save();
        ctx.fillStyle = canPlace ? 'rgba(46,204,113,0.35)' : 'rgba(231,76,60,0.35)';
        ctx.strokeStyle = canPlace ? '#2ecc71' : '#e74c3c';
        ctx.lineWidth = 2;
        ctx.fillRect(col * cs, row * cs, cs, cs);
        ctx.strokeRect(col * cs, row * cs, cs, cs);
        ctx.restore();
    }

    function getContext() { return _ctx; }
    function getCanvas() { return _canvas; }

    return { init, resize, clear, drawMap, drawPlacementPreview, getContext, getCanvas };
})();
