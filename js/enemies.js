/* =============================================
   enemies.js - 적 로직
   ============================================= */
'use strict';

let enemyIdCounter = 0;

class Enemy {
    constructor(defId, wave, path) {
        this.id = ++enemyIdCounter;
        this.defId = defId;
        this.def = ENEMY_DEFS[defId];
        this.wave = wave;

        this.pathPoints = path;
        this.pathIndex = 0;
        this.pathProgress = 0; // 경로 진행도 (0~1)

        // 위치: 시작점
        this.x = path[0].x;
        this.y = path[0].y;

        // 스탯 (웨이브 스케일링)
        const scale = Math.pow(this.def.hpScale, wave - 1);
        this.maxHP = Math.round(this.def.baseHP * scale);
        this.hp = this.maxHP;
        this.baseSpeed = this.def.baseSpeed;
        this.speed = this.baseSpeed;

        this.reward = this.def.reward;
        this.size = this.def.size;

        this.isDead = false;
        this.isReached = false; // 종점 도달

        // 감속 효과
        this.slowTimer = 0;
        this.slowFactor = 1;

        // 히트 플래시 효과
        this._hitFlash = 0;

        // 텐구 비행 효과
        this._flyAngle = 0;

        // 죽음 파티클
        this._deathAnim = 0;
        this._deathActive = false;
    }

    get hpRatio() { return Math.max(0, this.hp / this.maxHP); }

    applySlow(factor, duration) {
        if (this.slowFactor > factor) return;
        this.slowFactor = factor;
        this.slowTimer = duration || 1.5;
    }

    update(dt) {
        // 감속 처리
        if (this.slowTimer > 0) {
            this.slowTimer -= dt;
            this.speed = this.baseSpeed * (1 - this.slowFactor);
        } else {
            this.speed = this.baseSpeed;
            this.slowFactor = 0;
        }

        // 히트 플래시 감소
        if (this._hitFlash > 0) {
            this._hitFlash -= dt;
        }

        // 텐구 비행 애니메이션
        if (this.defId === 'tengu') {
            this._flyAngle += dt * 6;
        }

        if (this.pathIndex >= this.pathPoints.length - 1) {
            this.isReached = true;
            this.isDead = true;
            return;
        }

        const target = this.pathPoints[this.pathIndex + 1];
        const dx = target.x - this.x;
        const dy = target.y - this.y;
        const dist = Math.hypot(dx, dy);
        const moveAmt = this.speed * 60 * dt; // dt: 초

        if (moveAmt >= dist) {
            this.x = target.x;
            this.y = target.y;
            this.pathIndex++;
            this.pathProgress = this.pathIndex / (this.pathPoints.length - 1);
        } else {
            this.x += (dx / dist) * moveAmt;
            this.y += (dy / dist) * moveAmt;
            this.pathProgress = (this.pathIndex + (moveAmt / dist)) / (this.pathPoints.length - 1);
        }
    }

    takeDamage(amount) {
        this.hp -= amount;
        this._hitFlash = 0.12; // 히트 플래시 0.12초
        if (this.hp <= 0 && !this.isDead) {
            this.isDead = true;
            this._deathActive = true;
            this._deathAnim = 0.5;
        }
    }

    draw(ctx) {
        if (this.isReached) return;

        const { x, y, size } = this;

        ctx.save();

        // 감속 효과
        if (this.slowFactor > 0) {
            ctx.shadowColor = '#74b9ff';
            ctx.shadowBlur = 12;
        }

        // 텐구 비행 효과 (상하 흔들림 + 그림자)
        let drawY = y;
        if (this.defId === 'tengu') {
            drawY = y + Math.sin(this._flyAngle) * 4;
            // 지면 그림자
            ctx.save();
            ctx.globalAlpha = 0.25;
            ctx.beginPath();
            ctx.ellipse(x, y + size + 3, size * 0.7, size * 0.25, 0, 0, Math.PI * 2);
            ctx.fillStyle = '#000';
            ctx.fill();
            ctx.restore();
        }

        // 히트 플래시 효과
        if (this._hitFlash > 0) {
            ctx.shadowColor = '#fff';
            ctx.shadowBlur = 20;
        }

        // 몸체
        ctx.beginPath();
        ctx.arc(x, drawY, size, 0, Math.PI * 2);

        if (this._hitFlash > 0) {
            // 피격 시 밝은 색으로 반짝
            const flashAlpha = this._hitFlash / 0.12;
            ctx.fillStyle = `rgba(255,255,255,${flashAlpha * 0.7})`;
            ctx.fill();
            ctx.beginPath();
            ctx.arc(x, drawY, size, 0, Math.PI * 2);
        }

        ctx.fillStyle = this.def.color;
        ctx.fill();
        ctx.strokeStyle = this.def.outlineColor;
        ctx.lineWidth = 2;
        ctx.stroke();

        // 보스 특수 후광
        if (this.defId === 'boss') {
            ctx.save();
            ctx.globalAlpha = 0.2 + Math.sin(Date.now() * 0.005) * 0.1;
            ctx.beginPath();
            ctx.arc(x, drawY, size + 8, 0, Math.PI * 2);
            ctx.strokeStyle = '#ffd700';
            ctx.lineWidth = 2;
            ctx.shadowColor = '#ffd700';
            ctx.shadowBlur = 20;
            ctx.stroke();
            ctx.restore();
        }

        // 아이콘 레이블
        ctx.font = `bold ${size * 0.7}px sans-serif`;
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const label = this.def.id === 'small' ? '小' :
            this.def.id === 'normal' ? '鬼' :
                this.def.id === 'large' ? '大' :
                    this.def.id === 'tengu' ? '天' : '👹';
        ctx.fillText(label, x, drawY);

        ctx.restore();

        // HP 바
        this._drawHPBar(ctx);
    }

    _drawHPBar(ctx) {
        const barW = this.size * 2.2;
        const barH = 4;
        const barX = this.x - barW / 2;
        const barY = this.y - this.size - 8;

        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);

        // 색상: HP 비율에 따라
        const r = this.hpRatio;
        const color = r > 0.5 ? `hsl(${r * 100 + 20}, 90%, 50%)` :
            r > 0.25 ? '#fd9644' : '#e74c3c';
        ctx.fillStyle = color;
        ctx.fillRect(barX, barY, barW * r, barH);

        // 히트 시 HP바도 반짝
        if (this._hitFlash > 0) {
            ctx.globalAlpha = this._hitFlash / 0.12 * 0.5;
            ctx.fillStyle = '#fff';
            ctx.fillRect(barX, barY, barW * r, barH);
        }

        ctx.restore();
    }
}
