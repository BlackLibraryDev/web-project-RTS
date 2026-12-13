import { GameData } from "./core/data.js";
import { COLORS, CSS_COLORS } from "./core/theme.js";

// src/HexTile.js
export const HEX_SIZE = 72; // 타일 반지름(px)
export const FACILITY_ICON_TEXTURES = {};
export const FACILITY_ICON_EMOJIS = {
    redwood: '🌲', water: '💧', junkMine: '⛏️', well: '🚰', carScrap: '🚗',
    gasStation: '⛽', apartment: '🏢', boardingHouse: '🏠', baseCamp: '🏕️',
    mouseFarm: '🐭', fishBay: '🎣', yard: '🌾', huntingR: '🏹', waterPump: '🚰',
    radCleaner: '☢️', smith: '⚒️', zoo: '🦓', smallFarm: '🌱', bucher: '🥩'
};
const EMPTY_FACILITY_TEXTURE = 'facility_slot_empty';

function ensureEmptyFacilityTexture(scene){
    if (scene.textures.exists(EMPTY_FACILITY_TEXTURE)) return;
    const texture = scene.textures.createCanvas(EMPTY_FACILITY_TEXTURE, 1, 1);
    texture.context.clearRect(0, 0, 1, 1);
    texture.refresh();
}

// 지형 정의 (이동 비용, 색상 등)
export const TERRAIN_TYPES = {
    FOG: {id:-1, tag:'fog',  slot:0, color:COLORS.terrainFog, moveCost:1, isWalkable: true},
    EMPTY: { id: 0,tag:'empty',  slot:0, color: COLORS.terrainEmpty, moveCost: 1 ,isWalkable: false},
    WATER: { id: 1,tag:'water',  slot:1, color: COLORS.terrainWater, moveCost: 2 ,isWalkable: false},
    REDWOOD: { id: 2,tag:'redwood',  slot:6, color: COLORS.terrainRedwood, moveCost: 2 ,isWalkable: true},
    FIELD: { id: 3,tag: 'field', slot:6, color: COLORS.terrainField, moveCost: 1 ,isWalkable: true},
    MOUNTAIN: { id: 4,tag:'mountain',  slot:4,  color: COLORS.terrainMountain, moveCost: 5 ,isWalkable: true},
    ROAD: { id: 12, tag:'load', slot:0, color: COLORS.terrainRoad, moveCost: 0.5 ,isWalkable: true},
    VIL: { id: 11, tag:'vil', slot:6, color: COLORS.terrainVillage, moveCost: 1,isWalkable: true }
};


export class HexTile extends Phaser.GameObjects.Container {
    constructor(scene, x, y, q, r, terrainType, team =0) {
        super(scene, x, y);

        this.q = q; // Axial 좌표 Q (열)
        this.r = r; // Axial 좌표 R (행)
        this.terrain ={... terrainType};
        //this.isExplored = false; // 탐험 여부 (Fog of War)

        // 1. 육각형 배경 그래픽 생성
        this.teamGraphics = scene.add.graphics();

        this.bgGraphics = scene.add.graphics();
        this.drawHexagon(this.terrain, team );
        this.add([this.bgGraphics, this.teamGraphics]);

        // 2. 타일 상단 텍스트 (좌표 또는 건물/지형 이름 표시)
        this.label = scene.add.text(0, 0, `${q},${r}`, {
            fontSize: '14px',
            fill: CSS_COLORS.white
        }).setOrigin(0.5);
        this.add(this.label);

        ensureEmptyFacilityTexture(scene);
        this.facilitySlots = Array.from({ length: 6 }, (_, index) => {
            const angle = (Math.PI / 180) * (60 * index - 30);
            const slot = scene.add.container(40 * Math.cos(angle), 40 * Math.sin(angle));
            slot.image = scene.add.image(0, 0, EMPTY_FACILITY_TEXTURE).setDisplaySize(32, 32);
            slot.emoji = scene.add.text(0, 0, '', {
                fontFamily: 'Arial', fontSize: '36px', fill: CSS_COLORS.white
            }).setOrigin(0.5).setStroke(CSS_COLORS.black, 3);
            slot.add([slot.image, slot.emoji]);
            this.add(slot);
            return slot;
        });
        this.updateFacilitySlots(terrainType.facility);

        // 3. 마우스 클릭 히트 영역(Hit Area) 설정
        const points = this.getHexPoints();
        const polygon = new Phaser.Geom.Polygon(points);
        this.setInteractive(polygon, Phaser.Geom.Polygon.Contains);

        // 마우스 상호작용 이벤트
        this.on('pointerdown', () => {
            scene.events.emit('tileClicked', this);
            //console.log( terrainType)
        });

        this.on('pointerover', () => {
            this.bgGraphics.setAlpha(0.8);
        });

        this.on('pointerout', () => {
            this.bgGraphics.setAlpha(1.0);
        });

        // 씬에 Container 추가
        scene.add.existing(this);
    }

    updateFacilitySlots(facilities = []){
        const list = Array.isArray(facilities) ? facilities : [];
        let slotIndex = 0;

        for (const facility of list) {
            const requestedSlots = Math.max(0, Math.floor(Number(facility?.slot) || 0));
            const textureKey = facility
                ? (FACILITY_ICON_TEXTURES[facility.tag] ?? `facility_${facility.tag}`)
                : null;
            const hasTexture = Boolean(textureKey && this.scene.textures.exists(textureKey));
            const slotCount = Math.min(requestedSlots, this.facilitySlots.length - slotIndex);

            for (let i = 0; i < slotCount; i++, slotIndex++) {
                const slot = this.facilitySlots[slotIndex];
                slot.facilityTag = facility.tag;
                if (hasTexture) {
                    slot.image.setTexture(textureKey).setVisible(true);
                    slot.emoji.setVisible(false);
                } else {
                    slot.image.setTexture(EMPTY_FACILITY_TEXTURE).setVisible(true);
                    slot.emoji.setText(FACILITY_ICON_EMOJIS[facility.tag] ?? '🏗️');
                    slot.emoji.setVisible(true);
                }
            }
        }

        for (; slotIndex < this.facilitySlots.length; slotIndex++) {
            const slot = this.facilitySlots[slotIndex];
            slot.facilityTag = null;
            slot.image.setTexture(EMPTY_FACILITY_TEXTURE).setVisible(true);
            slot.emoji.setText('').setVisible(false);
        }
    }

    // 육각형 꼭짓점 계산 (Pointy-Top)
    getHexPoints() {
        const points = [];
        for (let i = 0; i < 6; i++) {
            const angleDeg = 60 * i - 30;
            const angleRad = (Math.PI / 180) * angleDeg;
            points.push(new Phaser.Geom.Point(
                HEX_SIZE * Math.cos(angleRad),
                HEX_SIZE * Math.sin(angleRad)
            ));
        }
        return points;
    }

    // 육각형 그리기
    drawHexagon(terrain, team=0 ) {
        // 1. 지형 데이터에 정의된 textureKey를 사용해 스프라이트 생성
        // 만약 키가 존재하지 않으면 기본 필드 텍스처로 폴백(Fallback) 처리
        const textureToUse =`tile_${terrain.tag}` ?? 'tile_field';
        this.tileSprite = this.scene.add.sprite(0, 0, textureToUse);
        
        // 2. 스프라이트 크기를 헥스 규격에 맞게 조절 (높이 기준 스케일링)
        const targetHeight = HEX_SIZE * 2;
        const scale = targetHeight / this.tileSprite.height;
        this.tileSprite.setScale(scale);

        this.add(this.tileSprite);

        const points = this.getHexPoints();
        this.bgGraphics.clear();
        this.bgGraphics.fillStyle(terrain.color, 0);
        this.bgGraphics.lineStyle(2, COLORS.tileOutline, 0.8);
        this.bgGraphics.fillPoints(points, true);
        this.bgGraphics.strokePoints(points, true);
        
        /*
        if(team>0){
            this.teamGraphics.clear()
            this.teamGraphics.fillStyle((team >1 ? COLORS.teamRed :  COLORS.primaryBlueAlt  ) , 0.5)
            //this.teamGraphics.lineStyle(2, (team >1 ? COLORS.teamRed :  COLORS.primaryBlue  ), 1);
            this.teamGraphics.fillPoints(points, true);
            this.teamGraphics.strokePoints(points, true);
        }
            */
    }
}
