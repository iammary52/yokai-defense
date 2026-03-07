/* =============================================
   pathfinder.js - 경로 계산 모듈
   ============================================= */
'use strict';

const Pathfinder = (() => {
    let _path = [];     // 픽셀 좌표 배열 [{x,y}]
    let _gridPath = []; // 격자 좌표 배열 [{col,row}]
    let _cellSize = 60;

    /** 맵 그리드에서 경로를 추출 (시작→끝 순서) */
    function buildPath(grid, cellSize) {
        _cellSize = cellSize;
        _gridPath = _extractGridPath(grid);
        _path = _gridPath.map(({ col, row }) => ({
            x: col * cellSize + cellSize / 2,
            y: row * cellSize + cellSize / 2,
        }));
    }

    /** 격자 경로 추출 - BFS로 시작점→끝점 탐색 */
    function _extractGridPath(grid) {
        let start = null, end = null;
        for (let r = 0; r < grid.length; r++) {
            for (let c = 0; c < grid[r].length; c++) {
                if (grid[r][c] === 2) start = { col: c, row: r };
                if (grid[r][c] === 3) end = { col: c, row: r };
            }
        }
        if (!start || !end) return [];

        // BFS
        const rows = grid.length, cols = grid[0].length;
        const visited = Array.from({ length: rows }, () => Array(cols).fill(false));
        const prev = Array.from({ length: rows }, () => Array(cols).fill(null));
        const queue = [start];
        visited[start.row][start.col] = true;

        const dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];
        while (queue.length) {
            const cur = queue.shift();
            if (cur.col === end.col && cur.row === end.row) break;
            for (const [dr, dc] of dirs) {
                const nr = cur.row + dr, nc = cur.col + dc;
                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols &&
                    !visited[nr][nc] && grid[nr][nc] !== 0) {
                    visited[nr][nc] = true;
                    prev[nr][nc] = cur;
                    queue.push({ col: nc, row: nr });
                }
            }
        }

        // 역추적
        const path = [];
        let cur = end;
        while (cur) {
            path.unshift(cur);
            cur = prev[cur.row][cur.col];
        }
        return path;
    }

    /** 픽셀 좌표 경로 반환 */
    function getPath() { return _path; }

    /** 격자 (col,row) → 경로 위인지 여부 */
    function isOnPath(col, row) {
        return _gridPath.some(p => p.col === col && p.row === row);
    }

    return { buildPath, getPath, isOnPath };
})();
