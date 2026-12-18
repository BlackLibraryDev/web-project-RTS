import { axialToPixel } from './hexUtils.js';
import { GameEvents } from './events.js';
import { COLORS, CSS_COLORS } from './core/theme.js';

export const UNIT_TYPES = Object.freeze({
    squad: { icon: '👥', label: '분대' },
    infantry: { icon: '🧍', label: '보병' },
    wildlife: { icon: '🐾', label: '야생동물' },
    vehicle: { icon: '🚙', label: '차량' }
});

export class Unit extends Phaser.GameObjects.Container {
    constructor(scene, object) {
        const pos = axialToPixel(object.q, object.r);
        super(scene, pos.x, pos.y);

        const type = UNIT_TYPES[object.type] ?? UNIT_TYPES.infantry;
        this.unitData = object;
        this.type = object.type ?? 'infantry';
        this.q = object.q;
        this.r = object.r;
        this.isMoving = false;
        this.currentTween = null;
        this.nextTile = null;

        this.selectionRing = scene.add.graphics();
        this.icon = object.texture && scene.textures.exists(object.texture)
            ? scene.add.image(0, 0, object.texture).setDisplaySize(48, 48)
            : scene.add.text(0, 0, object.icon ?? type.icon, {
                fontFamily: 'Arial', fontSize: '40px', fill: CSS_COLORS.white
            }).setOrigin(0.5).setStroke(CSS_COLORS.black, 3);

        const label = object.message ?? type.label;
        this.bubbleText = scene.add.text(0, -48, label, {
            fontFamily: 'Arial', fontSize: '15px', fill: CSS_COLORS.white
        }).setOrigin(0.5);
        const bubbleWidth = this.bubbleText.width + 18;
        this.bubble = scene.add.graphics();
        this.bubble.fillStyle(COLORS.modalSurface, 0.95);
        this.bubble.lineStyle(1, COLORS.white, 1);
        this.bubble.fillRoundedRect(-bubbleWidth / 2, -61, bubbleWidth, 26, 6);
        this.bubble.strokeRoundedRect(-bubbleWidth / 2, -61, bubbleWidth, 26, 6);
        this.bubble.fillTriangle(-6, -35, 6, -35, 0, -29);

        this.add([this.selectionRing, this.icon, this.bubble, this.bubbleText]);
        this.setDepth(30);
        this.setInteractive(new Phaser.Geom.Circle(0, 0, 28), Phaser.Geom.Circle.Contains);
        this.on('pointerdown', (pointer, localX, localY, event) => {
            event.stopPropagation();
            scene.events.emit('unitInspected', this);
        });
        scene.add.existing(this);
    }

    setSelected(selected) {
        this.selectionRing.clear();
        if (selected) {
            this.selectionRing.lineStyle(3, COLORS.primaryBlue, 1).strokeCircle(0, 0, 27);
        }
    }

    get team() {
        return this.unitData.team ?? 0;
    }

    isPlayerControlled() {
        return this.team === 1 && this.type !== 'wildlife';
    }

    moveAlongPath(path, onComplete, { autonomous = false } = {}) {
        if (!this.isPlayerControlled() && !(autonomous && this.type === 'wildlife')) return;
        this.stopMovement();
        const steps = path.slice(1);
        if (steps.length === 0) {
            onComplete?.();
            return;
        }
        this.isMoving = true;

        const stepNext = () => {
            if (!this.isMoving) return;
            const next = steps.shift();
            if (!next) {
                this.isMoving = false;
                this.currentTween = null;
                onComplete?.();
                return;
            }
            const target = axialToPixel(next.q, next.r);
            this.nextTile = { q: next.q, r: next.r };
            this.currentTween = this.scene.tweens.add({
                targets: this, x: target.x, y: target.y, duration: 500, ease: 'Linear',
                onComplete: () => {
                    const previous = { q: this.q, r: this.r };
                    this.q = next.q;
                    this.r = next.r;
                    this.unitData.q = this.q;
                    this.unitData.r = this.r;
                    this.nextTile = null;
                    this.currentTween = null;
                    this.scene.events.emit(GameEvents.MOVE_POINT, { q: this.q, r: this.r, previous, unit: this });
                    stepNext();
                }
            });
        };
        stepNext();
    }

    stopMovement() {
        this.isMoving = false;
        this.nextTile = null;
        if (this.currentTween) {
            this.currentTween.stop();
            this.currentTween = null;
            const pos = axialToPixel(this.q, this.r);
            this.setPosition(pos.x, pos.y);
        }
    }
}
