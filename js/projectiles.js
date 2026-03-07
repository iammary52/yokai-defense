/* =============================================
   projectiles.js - 투사체 로직
   ============================================= */
'use strict';

class Projectile {
    constructor(fromX, fromY, target, damage, color, size, slow, aoe) {
        this.x = fromX;
        this.y = fromY;
        this.target = target;
        this.damage = damage;
        this.color = color;
        this.size = size;
        this.slow = slow;   // 0~1 감속 계수
        this.aoe = aoe;    // 0이면 단일 타겟

        this.speed = 380;    // px/s
        this.isDone = false;

        // 꼬리 효과
        this._trail = [];
    }

    update(dt, enemies) {
        if (this.isDone) return;

        // 타겟이 죽었으면 소멸
        if (this.target.isDead) {
            this.isDone = true;
            return;
        }

        const dx = this.target.x - this.x;
        const dy = this.target.y - this.y;
        const dist = Math.hypot(dx, dy);
        const step = this.speed * dt;

        // 꼬리 기록
        this._trail.push({ x: this.x, y: this.y });
        if (this._trail.length > 5) this._trail.shift();

        if (step >= dist) {
            // 적중
            this.x = this.target.x;
            this.y = this.target.y;

            if (this.aoe > 0) {
                // 광역 피해
                enemies.forEach(e => {
                    if (!e.isDead && Math.hypot(e.x - this.x, e.y - this.y) <= this.aoe) {
                        e.takeDamage(this.damage);
                        if (this.slow > 0) e.applySlow(this.slow, 1.5);
                    }
                });
            } else {
                this.target.takeDamage(this.damage);
                if (this.slow > 0) this.target.applySlow(this.slow, 1.5);
            }

            this.isDone = true;
        } else {
            this.x += (dx / dist) * step;
            this.y += (dy / dist) * step;
        }
    }

    draw(ctx) {
        if (this.isDone) return;

        // 꼬리
        ctx.save();
        this._trail.forEach((pt, i) => {
            const alpha = (i + 1) / this._trail.length * 0.5;
            const r = this.size * ((i + 1) / this._trail.length) * 0.7;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
            ctx.fillStyle = this.color + Math.floor(alpha * 255).toString(16).padStart(2, '0');
            ctx.fill();
        });
        ctx.restore();

        // 발사체 본체
        ctx.save();
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.restore();
    }
}

/* =============================================
   파티클 효과 클래스
   ============================================= */
class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.vx = (Math.random() - 0.5) * 4;
        this.vy = (Math.random() - 0.5) * 4 - 2;
        this.alpha = 1;
        this.size = Math.random() * 5 + 3;
        this.color = color;
        this.life = Math.random() * 0.5 + 0.3;
        this.maxLife = this.life;
    }

    update(dt) {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += 0.1; // 중력
        this.life -= dt;
        this.alpha = Math.max(0, this.life / this.maxLife);
    }

    get isDone() { return this.life <= 0; }

    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.restore();
    }
}
