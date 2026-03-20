/* =============================================
   projectiles.js - 투사체 & 파티클 & 특수효과 로직
   ============================================= */
'use strict';

class Projectile {
    constructor(fromX, fromY, target, damage, color, size, slow, aoe, isCritical) {
        this.x = fromX;
        this.y = fromY;
        this.target = target;
        this.damage = damage;
        this.color = color;
        this.size = size;
        this.slow = slow;   // 0~1 감속 계수
        this.aoe = aoe;    // 0이면 단일 타겟
        this.isCritical = isCritical || false;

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
            this._hitResult = { x: this.x, y: this.y, aoe: this.aoe, isCritical: this.isCritical };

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

        const sz = this.isCritical ? this.size * 1.4 : this.size;

        // 꼬리
        ctx.save();
        this._trail.forEach((pt, i) => {
            const alpha = (i + 1) / this._trail.length * 0.5;
            const r = sz * ((i + 1) / this._trail.length) * 0.7;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
            ctx.fillStyle = this.color + Math.floor(alpha * 255).toString(16).padStart(2, '0');
            ctx.fill();
        });
        ctx.restore();

        // 발사체 본체
        ctx.save();
        ctx.shadowColor = this.isCritical ? '#fff' : this.color;
        ctx.shadowBlur = this.isCritical ? 18 : 10;
        ctx.beginPath();
        ctx.arc(this.x, this.y, sz, 0, Math.PI * 2);
        ctx.fillStyle = this.isCritical ? '#fff' : this.color;
        ctx.fill();

        // 크리티컬 외곽 링
        if (this.isCritical) {
            ctx.strokeStyle = this.color;
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        ctx.restore();
    }
}

/* =============================================
   파티클 효과 클래스
   ============================================= */
class Particle {
    constructor(x, y, color, type) {
        this.x = x;
        this.y = y;
        this.type = type || 'circle'; // circle, star, ring, spark
        this.vx = (Math.random() - 0.5) * 4;
        this.vy = (Math.random() - 0.5) * 4 - 2;
        this.alpha = 1;
        this.size = Math.random() * 5 + 3;
        this.color = color;
        this.life = Math.random() * 0.5 + 0.3;
        this.maxLife = this.life;
        this.rotation = Math.random() * Math.PI * 2;
        this.rotSpeed = (Math.random() - 0.5) * 8;
    }

    update(dt) {
        this.x += this.vx;
        this.y += this.vy;
        this.vy += 0.1; // 중력
        this.life -= dt;
        this.alpha = Math.max(0, this.life / this.maxLife);
        this.rotation += this.rotSpeed * dt;
    }

    get isDone() { return this.life <= 0; }

    draw(ctx) {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);

        switch (this.type) {
            case 'star':
                this._drawStar(ctx);
                break;
            case 'ring':
                this._drawRing(ctx);
                break;
            case 'spark':
                this._drawSpark(ctx);
                break;
            default:
                ctx.beginPath();
                ctx.arc(0, 0, this.size, 0, Math.PI * 2);
                ctx.fillStyle = this.color;
                ctx.fill();
        }

        ctx.restore();
    }

    _drawStar(ctx) {
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
            const angle = (i * 4 * Math.PI) / 5 - Math.PI / 2;
            const method = i === 0 ? 'moveTo' : 'lineTo';
            ctx[method](Math.cos(angle) * this.size, Math.sin(angle) * this.size);
        }
        ctx.closePath();
        ctx.fillStyle = this.color;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 6;
        ctx.fill();
    }

    _drawRing(ctx) {
        ctx.beginPath();
        ctx.arc(0, 0, this.size, 0, Math.PI * 2);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 2;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 8;
        ctx.stroke();
    }

    _drawSpark(ctx) {
        ctx.beginPath();
        ctx.moveTo(-this.size, 0);
        ctx.lineTo(this.size, 0);
        ctx.moveTo(0, -this.size);
        ctx.lineTo(0, this.size);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 1.5;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 6;
        ctx.stroke();
    }
}

/* =============================================
   플로팅 데미지 숫자
   ============================================= */
class FloatingText {
    constructor(x, y, text, color, size, isCritical) {
        this.x = x + (Math.random() - 0.5) * 20;
        this.y = y - 10;
        this.text = text;
        this.color = color || '#fff';
        this.fontSize = size || 14;
        this.isCritical = isCritical || false;
        this.vy = -60; // 위로 올라감
        this.life = 0.8;
        this.maxLife = 0.8;
        this.scale = this.isCritical ? 1.5 : 1.0;
    }

    update(dt) {
        this.y += this.vy * dt;
        this.vy *= 0.96; // 감속
        this.life -= dt;
        // 크리티컬은 처음에 크게 나타났다가 줄어듦
        if (this.isCritical && this.life > this.maxLife * 0.7) {
            this.scale = 1.5 + (this.life / this.maxLife - 0.7) * 3;
        }
    }

    get isDone() { return this.life <= 0; }

    draw(ctx) {
        const alpha = Math.max(0, this.life / this.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = `bold ${Math.round(this.fontSize * this.scale)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (this.isCritical) {
            ctx.shadowColor = '#ff0';
            ctx.shadowBlur = 12;
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 3;
            ctx.strokeText(this.text, this.x, this.y);
        } else {
            ctx.shadowColor = '#000';
            ctx.shadowBlur = 4;
        }

        ctx.fillStyle = this.color;
        ctx.fillText(this.text, this.x, this.y);
        ctx.restore();
    }
}

/* =============================================
   AOE 폭발 링 효과
   ============================================= */
class ExplosionRing {
    constructor(x, y, maxRadius, color) {
        this.x = x;
        this.y = y;
        this.radius = 0;
        this.maxRadius = maxRadius;
        this.color = color;
        this.life = 0.35;
        this.maxLife = 0.35;
    }

    update(dt) {
        this.life -= dt;
        const progress = 1 - this.life / this.maxLife;
        this.radius = this.maxRadius * progress;
    }

    get isDone() { return this.life <= 0; }

    draw(ctx) {
        const alpha = Math.max(0, this.life / this.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.6;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 3;
        ctx.shadowColor = this.color;
        ctx.shadowBlur = 15;
        ctx.stroke();

        // 내부 채우기 (페이드)
        ctx.globalAlpha = alpha * 0.15;
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.restore();
    }
}

/* =============================================
   콤보 카운터 표시
   ============================================= */
class ComboDisplay {
    constructor() {
        this.count = 0;
        this.timer = 0;
        this.displayTimer = 0;
        this.x = 0;
        this.y = 0;
        this.scale = 1;
    }

    addKill(x, y) {
        this.count++;
        this.timer = 2.0; // 2초 내 다음 킬이 없으면 리셋
        this.displayTimer = 0.4;
        this.x = x;
        this.y = y;
        this.scale = 1.5;
        return this.count;
    }

    update(dt) {
        if (this.count > 0) {
            this.timer -= dt;
            this.displayTimer -= dt;
            this.scale = Math.max(1, this.scale - dt * 3);
            if (this.timer <= 0) {
                this.count = 0;
            }
        }
    }

    get isDone() { return false; } // 영구 객체

    draw(ctx) {
        if (this.count < 3) return; // 3콤보부터 표시

        const alpha = Math.min(1, this.timer);
        ctx.save();
        ctx.globalAlpha = alpha;

        // 콤보 텍스트 (화면 우상단)
        const fontSize = Math.round(24 * this.scale);
        ctx.font = `bold ${fontSize}px sans-serif`;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';

        const tx = ctx.canvas.width - 15;
        const ty = 15;

        // 배경
        ctx.shadowColor = this._getComboColor();
        ctx.shadowBlur = 20;

        ctx.strokeStyle = '#000';
        ctx.lineWidth = 4;
        ctx.strokeText(`${this.count} COMBO!`, tx, ty);

        ctx.fillStyle = this._getComboColor();
        ctx.fillText(`${this.count} COMBO!`, tx, ty);

        // 보너스 표시
        if (this.count >= 5) {
            ctx.font = 'bold 12px sans-serif';
            ctx.fillStyle = '#ffd700';
            ctx.shadowBlur = 8;
            const bonus = this._getComboBonus();
            ctx.fillText(`+${bonus}% 보너스!`, tx, ty + fontSize + 4);
        }

        ctx.restore();
    }

    _getComboColor() {
        if (this.count >= 15) return '#ff0000';
        if (this.count >= 10) return '#ff6600';
        if (this.count >= 7) return '#ffcc00';
        if (this.count >= 5) return '#ffff00';
        return '#ffd700';
    }

    _getComboBonus() {
        if (this.count >= 15) return 30;
        if (this.count >= 10) return 20;
        if (this.count >= 7) return 15;
        if (this.count >= 5) return 10;
        return 0;
    }

    getBonusMultiplier() {
        return 1 + this._getComboBonus() / 100;
    }
}

/* =============================================
   화면 흔들림 효과
   ============================================= */
class ScreenShake {
    constructor() {
        this.intensity = 0;
        this.duration = 0;
        this.timer = 0;
        this.offsetX = 0;
        this.offsetY = 0;
    }

    shake(intensity, duration) {
        this.intensity = intensity;
        this.duration = duration;
        this.timer = duration;
    }

    update(dt) {
        if (this.timer > 0) {
            this.timer -= dt;
            const progress = this.timer / this.duration;
            const amt = this.intensity * progress;
            this.offsetX = (Math.random() - 0.5) * amt * 2;
            this.offsetY = (Math.random() - 0.5) * amt * 2;
        } else {
            this.offsetX = 0;
            this.offsetY = 0;
        }
    }

    get isActive() { return this.timer > 0; }
}

/* =============================================
   파워업 드롭 아이템
   ============================================= */
class PowerUp {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.type = type; // 'gold', 'heal', 'damage_boost'
        this.life = 6.0; // 6초간 존재
        this.maxLife = 6.0;
        this.size = 18;
        this.collected = false;
        this._time = 0;
        this._bobOffset = Math.random() * Math.PI * 2;
    }

    get isDone() { return this.collected || this.life <= 0; }

    update(dt) {
        this.life -= dt;
        this._time += dt;
    }

    isClickable(clickX, clickY) {
        return Math.hypot(clickX - this.x, clickY - this.y) <= this.size + 10;
    }

    collect() {
        this.collected = true;
    }

    draw(ctx) {
        if (this.isDone) return;

        const bob = Math.sin(this._time * 3 + this._bobOffset) * 4;
        const alpha = this.life < 1.5 ? this.life / 1.5 : 1;
        const pulse = 1 + Math.sin(this._time * 5) * 0.1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(this.x, this.y + bob);
        ctx.scale(pulse, pulse);

        // 빛나는 원 배경
        ctx.beginPath();
        ctx.arc(0, 0, this.size, 0, Math.PI * 2);
        ctx.fillStyle = this._getBgColor();
        ctx.shadowColor = this._getGlowColor();
        ctx.shadowBlur = 15;
        ctx.fill();

        // 아이콘
        ctx.font = `${this.size}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this._getEmoji(), 0, 1);

        ctx.restore();
    }

    _getBgColor() {
        switch (this.type) {
            case 'gold': return 'rgba(241,196,15,0.5)';
            case 'heal': return 'rgba(46,204,113,0.5)';
            case 'damage_boost': return 'rgba(231,76,60,0.5)';
            default: return 'rgba(255,255,255,0.5)';
        }
    }

    _getGlowColor() {
        switch (this.type) {
            case 'gold': return '#f1c40f';
            case 'heal': return '#2ecc71';
            case 'damage_boost': return '#e74c3c';
            default: return '#fff';
        }
    }

    _getEmoji() {
        switch (this.type) {
            case 'gold': return '💰';
            case 'heal': return '💖';
            case 'damage_boost': return '⚡';
            default: return '✨';
        }
    }
}

/* =============================================
   보스 등장 경고 효과
   ============================================= */
class BossWarning {
    constructor(canvasW, canvasH) {
        this.life = 2.0;
        this.maxLife = 2.0;
        this.canvasW = canvasW;
        this.canvasH = canvasH;
    }

    get isDone() { return this.life <= 0; }

    update(dt) {
        this.life -= dt;
    }

    draw(ctx) {
        const progress = 1 - this.life / this.maxLife;
        const flash = Math.sin(progress * Math.PI * 8) * 0.5 + 0.5;

        ctx.save();
        // 화면 가장자리 빨간 비네트
        const alpha = flash * 0.3 * (this.life / this.maxLife);
        ctx.globalAlpha = alpha;
        const gradient = ctx.createRadialGradient(
            this.canvasW / 2, this.canvasH / 2, this.canvasW * 0.3,
            this.canvasW / 2, this.canvasH / 2, this.canvasW * 0.7
        );
        gradient.addColorStop(0, 'transparent');
        gradient.addColorStop(1, '#ff0000');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, this.canvasW, this.canvasH);

        // WARNING 텍스트
        if (progress < 0.7) {
            ctx.globalAlpha = flash * 0.9;
            ctx.font = 'bold 36px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.shadowColor = '#ff0000';
            ctx.shadowBlur = 25;
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 4;
            ctx.strokeText('⚠ 보스 출현! ⚠', this.canvasW / 2, this.canvasH / 2 - 30);
            ctx.fillStyle = '#ff4444';
            ctx.fillText('⚠ 보스 출현! ⚠', this.canvasW / 2, this.canvasH / 2 - 30);
        }

        ctx.restore();
    }
}
