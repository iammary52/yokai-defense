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
        this._time = 0;     // 주변 이펙트용 누적 시간
        this._levelUpTimer = 0; // 레벨업 이펙트 타이머
        this._damageBoost = 0;  // 외부 데미지 부스트 (파워업)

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
    get buff() { return this.stats.buff || 0; }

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
            this._levelUpTimer = 1.0; // 1초 레벨업 이펙트
            return true;
        }
        return false;
    }

    /** 키츠네 버프 범위에 있는지 계산 */
    getBuffedDamage(towers) {
        let bonus = 1.0 + this._damageBoost;
        if (this.defId === 'kitsune') return this.damage * bonus; // 키츠네는 자기 자신 버프 X
        towers.forEach(t => {
            if (t.defId === 'kitsune' && t.id !== this.id) {
                const dist = Math.hypot(t.x - this.x, t.y - this.y);
                if (dist <= t.range) {
                    bonus += t.buff;
                }
            }
        });
        return Math.round(this.damage * bonus);
    }

    /** dt: 초 단위 델타타임, enemies 배열 → 발사할 Projectile[] 반환 */
    update(dt, enemies, allTowers) {
        this._time += dt;
        if (this._levelUpTimer > 0) this._levelUpTimer -= dt;
        this._fireCooldown -= dt;
        if (this._fireCooldown > 0) return [];

        const targets = this._findTargets(enemies);
        if (targets.length === 0) return [];

        const projectiles = [];
        const shotCount = Math.min(this.multiShot, targets.length);
        const finalDamage = allTowers ? this.getBuffedDamage(allTowers) : this.damage;

        for (let i = 0; i < shotCount; i++) {
            // 크리티컬 히트 판정
            const isCritical = Math.random() < CONFIG.CRIT_CHANCE;
            const dmg = isCritical ? Math.round(finalDamage * CONFIG.CRIT_MULTIPLIER) : finalDamage;

            projectiles.push(
                new Projectile(
                    this.x, this.y,
                    targets[i],
                    dmg,
                    this.def.projColor,
                    this.def.projSize,
                    this.slow,
                    this.aoe,
                    isCritical,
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
                case 'kitsune':  SoundSystem.playKitsuneShoot(); break;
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

        // 주변 이펙트 (타워 스프라이트 아래에 렌더링)
        this._drawAmbientEffect(ctx);

        // 레벨업 이펙트
        if (this._levelUpTimer > 0) {
            this._drawLevelUpEffect(ctx);
        }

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

    /* ======== 레벨업 이펙트 ======== */
    _drawLevelUpEffect(ctx) {
        const progress = 1 - this._levelUpTimer;
        const cs = this.cellSize;

        ctx.save();

        // 빛나는 링 확장
        const ringRadius = cs * 0.4 + progress * cs * 0.6;
        ctx.globalAlpha = this._levelUpTimer * 0.8;
        ctx.beginPath();
        ctx.arc(this.x, this.y, ringRadius, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#ffd700';
        ctx.shadowBlur = 20;
        ctx.stroke();

        // 별 파티클들
        for (let i = 0; i < 8; i++) {
            const angle = (i / 8) * Math.PI * 2 + progress * Math.PI;
            const r = cs * 0.3 + progress * cs * 0.5;
            const sx = this.x + Math.cos(angle) * r;
            const sy = this.y + Math.sin(angle) * r;
            const starSize = cs * 0.06 * this._levelUpTimer;

            ctx.globalAlpha = this._levelUpTimer;
            ctx.font = `${Math.round(starSize * 10)}px serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('✦', sx, sy);
        }

        ctx.restore();
    }

    /* ======== 캐릭터별 주변 이펙트 ======== */

    _drawAmbientEffect(ctx) {
        const t = this._time;
        switch (this.defId) {
            case 'miko':    this._drawLeafEffect(ctx, t); break;
            case 'samurai': this._drawFireEffect(ctx, t); break;
            case 'ninja':   this._drawLightningEffect(ctx, t); break;
            case 'onmyoji': this._drawTyphoonEffect(ctx, t); break;
            case 'kitsune': this._drawFoxFireEffect(ctx, t); break;
        }
    }

    /** 미코 - 나뭇잎 이펙트 (초록/연두 나뭇잎이 천천히 공전) */
    _drawLeafEffect(ctx, t) {
        const cx = this.x, cy = this.y, cs = this.cellSize;
        ctx.save();
        for (let i = 0; i < 6; i++) {
            const angle = t * 0.75 + (i / 6) * Math.PI * 2;
            const r = cs * 0.53 + Math.sin(t * 1.4 + i * 1.1) * cs * 0.05;
            const lx = cx + Math.cos(angle) * r;
            const ly = cy + Math.sin(angle) * r;

            ctx.save();
            ctx.translate(lx, ly);
            ctx.rotate(angle + Math.PI / 2 + Math.sin(t * 1.8 + i) * 0.35);
            ctx.globalAlpha = 0.62 + Math.sin(t * 2.1 + i * 0.9) * 0.25;
            ctx.shadowColor = '#4CAF50';
            ctx.shadowBlur = 6;
            ctx.beginPath();
            ctx.ellipse(0, 0, cs * 0.055, cs * 0.115, 0, 0, Math.PI * 2);
            ctx.fillStyle = i % 2 === 0 ? '#55a630' : '#aacc00';
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(0, -cs * 0.1);
            ctx.lineTo(0, cs * 0.1);
            ctx.strokeStyle = 'rgba(255,255,255,0.25)';
            ctx.lineWidth = 0.8;
            ctx.stroke();
            ctx.restore();
        }
        ctx.restore();
    }

    /** 사무라이 - 불꽃 이펙트 */
    _drawFireEffect(ctx, t) {
        const cx = this.x, cy = this.y, cs = this.cellSize;
        ctx.save();

        ctx.globalAlpha = 0.16 + Math.sin(t * 3.1) * 0.07;
        ctx.beginPath();
        ctx.arc(cx, cy, cs * 0.53, 0, Math.PI * 2);
        ctx.fillStyle = '#ff6b00';
        ctx.shadowColor = '#ff4500';
        ctx.shadowBlur = 14;
        ctx.fill();

        const flameCount = 8;
        for (let i = 0; i < flameCount; i++) {
            const baseAngle = (i / flameCount) * Math.PI * 2 + t * 0.4;
            const flicker = Math.sin(t * 5.5 + i * 1.1) * 0.16;
            const r = cs * (0.44 + flicker);
            const fx = cx + Math.cos(baseAngle) * r;
            const fy = cy + Math.sin(baseAngle) * r;
            const sz = cs * (0.07 + Math.sin(t * 4.8 + i * 1.3) * 0.035);
            const alpha = 0.5 + Math.sin(t * 6.2 + i * 0.9) * 0.32;

            ctx.globalAlpha = Math.max(0.1, alpha);
            ctx.shadowColor = '#ff4500';
            ctx.shadowBlur = 9;
            ctx.beginPath();
            ctx.arc(fx, fy, sz, 0, Math.PI * 2);

            if (i % 3 === 0)      ctx.fillStyle = '#ffdd00';
            else if (i % 3 === 1) ctx.fillStyle = '#ff6600';
            else                  ctx.fillStyle = '#ff3300';
            ctx.fill();
        }

        ctx.restore();
    }

    /** 닌자 - 번개 이펙트 */
    _drawLightningEffect(ctx, t) {
        const cx = this.x, cy = this.y, cs = this.cellSize;
        ctx.save();

        const sparkCount = 8;
        for (let i = 0; i < sparkCount; i++) {
            const angle = t * 4.0 + (i / sparkCount) * Math.PI * 2;
            const r = cs * 0.47 + Math.sin(t * 8.5 + i * 1.4) * cs * 0.05;
            const sx = cx + Math.cos(angle) * r;
            const sy = cy + Math.sin(angle) * r;
            const alpha = 0.3 + Math.abs(Math.sin(t * 11 + i * 2.3)) * 0.55;
            const sz = cs * (0.024 + Math.abs(Math.sin(t * 13 + i)) * 0.02);

            ctx.globalAlpha = alpha;
            ctx.shadowColor = '#9b59b6';
            ctx.shadowBlur = 7;
            ctx.beginPath();
            ctx.arc(sx, sy, sz, 0, Math.PI * 2);
            if (i % 3 === 0)      ctx.fillStyle = '#ffffff';
            else if (i % 3 === 1) ctx.fillStyle = '#d7bde2';
            else                  ctx.fillStyle = '#9b59b6';
            ctx.fill();
        }

        const flashT = (t * 2.3) % 1.8;
        if (flashT < 0.10) {
            const fadeAlpha = 1 - flashT / 0.10;
            ctx.globalAlpha = fadeAlpha * 0.9;
            ctx.strokeStyle = '#f0e6ff';
            ctx.shadowColor = '#9b59b6';
            ctx.shadowBlur = 14;
            ctx.lineWidth = 1.8;

            const ang1 = Math.sin(t * 19) * Math.PI;
            const ang2 = ang1 + Math.PI + Math.sin(t * 13) * 0.55;
            const rr = cs * 0.38;
            const p1x = cx + Math.cos(ang1) * rr;
            const p1y = cy + Math.sin(ang1) * rr;
            const p2x = cx + Math.cos(ang2) * rr;
            const p2y = cy + Math.sin(ang2) * rr;
            const mx = (p1x + p2x) / 2 + Math.sin(t * 37) * cs * 0.14;
            const my = (p1y + p2y) / 2 + Math.cos(t * 29) * cs * 0.14;

            ctx.beginPath();
            ctx.moveTo(p1x, p1y);
            ctx.lineTo(mx, my);
            ctx.lineTo(p2x, p2y);
            ctx.stroke();
        }

        ctx.restore();
    }

    /** 음양사 - 태풍 이펙트 */
    _drawTyphoonEffect(ctx, t) {
        const cx = this.x, cy = this.y, cs = this.cellSize;
        ctx.save();

        const arms = 3;
        const pts = 10;
        for (let arm = 0; arm < arms; arm++) {
            const armOffset = (arm / arms) * Math.PI * 2;
            for (let j = 0; j < pts; j++) {
                const prog = j / pts;
                const angle = armOffset + t * 2.3 + prog * Math.PI * 2.8;
                const r = cs * 0.1 + prog * cs * 0.47;
                const px = cx + Math.cos(angle) * r;
                const py = cy + Math.sin(angle) * r;
                const alpha = prog * 0.82 * (0.5 + Math.sin(t * 3.8 + arm * 2.1) * 0.38);
                const sz = cs * (0.02 + prog * 0.024);

                ctx.globalAlpha = Math.max(0, alpha);
                ctx.shadowColor = '#3498db';
                ctx.shadowBlur = 5;
                if (prog < 0.35)      ctx.fillStyle = '#74b9ff';
                else if (prog < 0.7)  ctx.fillStyle = '#3498db';
                else                  ctx.fillStyle = '#a8d8ea';

                ctx.beginPath();
                ctx.arc(px, py, sz, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.globalAlpha = 0.13 + Math.sin(t * 2.8) * 0.06;
        ctx.strokeStyle = '#74b9ff';
        ctx.shadowColor = '#3498db';
        ctx.shadowBlur = 7;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 6]);
        ctx.lineDashOffset = -t * 22;
        ctx.beginPath();
        ctx.arc(cx, cy, cs * 0.57 + Math.sin(t * 3.5) * cs * 0.025, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.restore();
    }

    /** 키츠네 - 여우불 이펙트 (핑크/보라 도깨비불 + 버프 링) */
    _drawFoxFireEffect(ctx, t) {
        const cx = this.x, cy = this.y, cs = this.cellSize;
        ctx.save();

        // 여우불 (도깨비불 파티클)
        const fireCount = 5;
        for (let i = 0; i < fireCount; i++) {
            const angle = t * 1.2 + (i / fireCount) * Math.PI * 2;
            const r = cs * 0.48 + Math.sin(t * 2.5 + i * 1.7) * cs * 0.08;
            const fx = cx + Math.cos(angle) * r;
            const fy = cy + Math.sin(angle) * r;

            // 꼬리 효과
            for (let trail = 2; trail >= 0; trail--) {
                const trailAngle = angle - trail * 0.15;
                const trailR = r - trail * cs * 0.03;
                const tx = cx + Math.cos(trailAngle) * trailR;
                const ty = cy + Math.sin(trailAngle) * trailR;
                const trailAlpha = (0.15 - trail * 0.04);
                const trailSize = cs * (0.06 - trail * 0.015);

                ctx.globalAlpha = trailAlpha;
                ctx.beginPath();
                ctx.arc(tx, ty, trailSize, 0, Math.PI * 2);
                ctx.fillStyle = '#e056a0';
                ctx.fill();
            }

            const sz = cs * (0.07 + Math.sin(t * 4.2 + i * 2.1) * 0.025);
            const alpha = 0.55 + Math.sin(t * 3.8 + i * 1.5) * 0.3;

            ctx.globalAlpha = Math.max(0.1, alpha);
            ctx.shadowColor = '#ff69b4';
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.arc(fx, fy, sz, 0, Math.PI * 2);
            ctx.fillStyle = i % 2 === 0 ? '#ff69b4' : '#e056a0';
            ctx.fill();

            // 내부 밝은 코어
            ctx.beginPath();
            ctx.arc(fx, fy, sz * 0.4, 0, Math.PI * 2);
            ctx.fillStyle = '#fff';
            ctx.globalAlpha = alpha * 0.5;
            ctx.fill();
        }

        // 버프 범위 링 (부드러운 펄스)
        if (this.buff > 0) {
            ctx.globalAlpha = 0.08 + Math.sin(t * 2.0) * 0.04;
            ctx.beginPath();
            ctx.arc(cx, cy, this.range, 0, Math.PI * 2);
            ctx.strokeStyle = '#ff69b4';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 8]);
            ctx.lineDashOffset = -t * 15;
            ctx.stroke();
            ctx.setLineDash([]);
        }

        ctx.restore();
    }
}
