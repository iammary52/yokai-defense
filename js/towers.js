/* =============================================
   towers.js - 타워 로직
   ============================================= */
'use strict';

let towerIdCounter = 0;

class Tower {
    constructor(col, row, defId, cellSize) {
        this.id = ++towerIdCounter;
        this.defId = defId;
        this.def = TOWER_DEFS[defId];
        this.col = col;
        this.row = row;
        this.cellSize = cellSize;
        this.x = col * cellSize + cellSize / 2;
        this.y = row * cellSize + cellSize / 2;
        this.level = 1;     // 1~maxLevel
        this.totalCost = this.def.cost;

        this._fireCooldown = 0;
        this._image = null;

        // 이미지 미리 로드
        const img = new Image();
        img.src = this.def.image;
        img.onload = () => { this._image = img; };
        img.onerror = () => { this._image = null; };
    }

    get stats() {
        return this.def.stats[this.level - 1];
    }

    get damage() { return this.stats.damage; }
    get range() { return this.stats.range; }
    get fireRate() { return this.stats.fireRate; }   // 초당 발사
    get slow() { return this.stats.slow || 0; }
    get aoe() { return this.stats.aoe || 0; }
    get multiShot() { return this.stats.multiShot || 1; }

    get upgradeCost() {
        if (this.level >= this.def.maxLevel) return null;
        return this.def.upgradeCosts[this.level - 1];
    }

    get sellValue() {
        return Math.floor(this.totalCost * 0.6);
    }

    upgrade() {
        if (this.level < this.def.maxLevel) {
            this.totalCost += this.upgradeCost;
            this.level++;
            return true;
        }
        return false;
    }

    /** dt: 초 단위 델타타임, enemies 배열 → 발사할 Projectile[] 반환 */
    update(dt, enemies) {
        this._fireCooldown -= dt;
        if (this._fireCooldown > 0) return [];

        const targets = this._findTargets(enemies);
        if (targets.length === 0) return [];

        const projectiles = [];
        const shotCount = Math.min(this.multiShot, targets.length);
        for (let i = 0; i < shotCount; i++) {
            projectiles.push(
                new Projectile(
                    this.x, this.y,
                    targets[i],
                    this.damage,
                    this.def.projColor,
                    this.def.projSize,
                    this.slow,
                    this.aoe,
                )
            );
        }
        this._fireCooldown = 1 / this.fireRate;

        // 발사 효과음
        if (typeof SoundSystem !== 'undefined') {
            switch (this.defId) {
                case 'miko':     SoundSystem.playMikoShoot(); break;
                case 'samurai':  SoundSystem.playSamuraiShoot(); break;
                case 'ninja':    SoundSystem.playNinjaShoot(); break;
                case 'onmyoji':  SoundSystem.playOnmyojiShoot(); break;
            }
        }

        return projectiles;
    }

    /** 가장 가까운 (진행도 높은) 적을 최대 multiShot 만큼 반환 */
    _findTargets(enemies) {
        const inRange = enemies.filter(e =>
            !e.isDead &&
            Math.hypot(e.x - this.x, e.y - this.y) <= this.range
        );
        // 경로 진행도 높은 순으로 정렬
        inRange.sort((a, b) => b.pathIndex - a.pathIndex ||
            b.pathProgress - a.pathProgress);
        return inRange.slice(0, this.multiShot);
    }

    /** 사거리 원 표시 여부 */
    drawRange(ctx, selected) {
        if (!selected) return;
        ctx.save();
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.range, 0, Math.PI * 2);
        ctx.strokeStyle = this.def.color + '88';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.fillStyle = this.def.color + '18';
        ctx.fill();
        ctx.restore();
    }

    draw(ctx, selected) {
        const cs = this.cellSize;
        const x = this.col * cs, y = this.row * cs;

        // 타일 배경
        ctx.save();
        if (selected) {
            ctx.shadowColor = this.def.color;
            ctx.shadowBlur = 16;
        }

        // 배경 원
        ctx.beginPath();
        ctx.arc(this.x, this.y, cs * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = this.def.color + '33';
        ctx.fill();
        ctx.strokeStyle = selected ? '#ffd700' : this.def.color + '88';
        ctx.lineWidth = selected ? 2.5 : 1.5;
        ctx.stroke();

        // 이미지 or 이모지
        if (this._image) {
            const s = cs * 0.72;
            ctx.save();
            ctx.beginPath();
            ctx.arc(this.x, this.y, cs * 0.38, 0, Math.PI * 2);
            ctx.clip();
            ctx.drawImage(this._image, this.x - s / 2, this.y - s / 2, s, s);
            ctx.restore();
        } else {
            ctx.font = `${cs * 0.5}px serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(this.def.emoji, this.x, this.y);
        }

        // 레벨 별표
        if (this.level > 1) {
            ctx.font = `${cs * 0.18}px sans-serif`;
            ctx.fillStyle = '#ffd700';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillText('★'.repeat(this.level - 1), this.x, y + cs * 0.04);
        }

        ctx.restore();
    }
}
