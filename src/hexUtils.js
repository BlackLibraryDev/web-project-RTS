// src/hexUtils.js
import { GameData } from './core/data.js';
import { HEX_SIZE } from './HexTile.js';
import { startX, startY } from './metaMap.js';
import { COLORS } from './core/theme.js';


// 1. 두 헥스 좌표 간의 거리 계산
export function axialDistance(q1, r1, q2, r2) {
    return (Math.abs(q1 - q2) + Math.abs(r1 - r2) + Math.abs((q1 + r1) - (q2 + r2))) / 2;
}

// 2. 부동소수점 축 좌표를 가장 가까운 정수 헥스 좌표로 반올림
function axialRound(q, r) {
    let s = -q - r;
    let rq = Math.round(q);
    let rr = Math.round(r);
    let rs = Math.round(s);

    const q_diff = Math.abs(rq - q);
    const r_diff = Math.abs(rr - r);
    const s_diff = Math.abs(rs - s);

    if (q_diff > r_diff && q_diff > s_diff) {
        rq = -rr - rs;
    } else if (r_diff > s_diff) {
        rr = -rq - rs;
    } else {
        rs = -rq - rr;
    }
    return { q: rq, r: rr };
}

// 3. 두 타일 사이의 모든 경유지(Path) 좌표 배열 반환
export function getHexLine(q1, r1, q2, r2) {
    const N = axialDistance(q1, r1, q2, r2);
    const results = [];
    
    for (let i = 0; i <= N; i++) {
        const t = N === 0 ? 0 : i / N;
        const q = q1 + (q2 - q1) * t;
        const r = r1 + (r2 - r1) * t;
        results.push(axialRound(q, r));
    }
    return results;
}

// Axial 좌표를 화면 픽셀 좌표로 변환하는 헬퍼
export function axialToPixel(q, r) {
        const xOffset = (r % 2 !== 0) ? (Math.sqrt(3) * HEX_SIZE / 2) : 0;
        const x = startX + (Math.sqrt(3) * HEX_SIZE) * q + xOffset;
        const y = startY + HEX_SIZE * (3 / 2 * r);

        return { x, y };
}

/**
 * 플레이어가 점령한 영토의 외곽선만 추출해 점선(Dashed Line)으로 렌더링합니다.
 * (Pointy-top 헥사곤 + odd-r 2차원 배열 mapDatas[row][col] 기준)
 */
export class TerritoryBorderRenderer {
    constructor(scene, hexRadius) {
        this.scene = scene;
        this.hexRadius = hexRadius;
        // 타일 위에 테두리가 보이도록 depth 설정
        this.graphics = scene.add.graphics().setDepth(50);
        this.residentGraphics = scene.add.graphics().setDepth(49);
    }

    /**
     * 헥사곤의 6개 꼭짓점 좌표 반환 (Pointy-top 기준: 30도부터 60도 간격)
     */
    getHexCorners(cx, cy) {
        const corners = [];
        for (let i = 0; i < 6; i++) {
            const angleRad = Phaser.Math.DegToRad(60 * i + 30);
            corners.push({
                x: cx + this.hexRadius * Math.cos(angleRad),
                y: cy + this.hexRadius * Math.sin(angleRad)
            });
        }
        return corners;
    }

    /**
     * odd-r 오프셋 좌표계에서 변 인덱스(0~5)와 정확히 대응하는 이웃 [dRow, dCol] 반환
     * corner[0](30도)~corner[1](90도) = 우하단 변 ... 순서에 맞춘 방향 매핑
     */
    getNeighborByEdge(row, col, edgeIndex, mapDatas) {
        const isOddRow = (row % 2) !== 0;

        // Pointy-top 6개 변(0: 우하, 1: 좌하, 2: 좌, 3: 좌상, 4: 우상, 5: 우)에 대응하는 odd-r 오프셋
        const oddOffsets  = [[1, 1], [1, 0], [0, -1], [-1, 0], [-1, 1], [0, 1]];
        const evenOffsets = [[1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [0, 1]];

        const [dRow, dCol] = isOddRow ? oddOffsets[edgeIndex] : evenOffsets[edgeIndex];
        const nRow = row + dRow;
        const nCol = col + dCol;

        if (nRow < 0 || nRow >= mapDatas.length) return null;
        if (nCol < 0 || nCol >= mapDatas[nRow].length) return null;
        return mapDatas[nRow][nCol];
    }

    /**
     * 두 점 (p1, p2) 사이에 점선(Dashed Line) 그리기
     */
    drawDashedSegment(p1, p2, dashLen = 6, gapLen = 4, graphics = this.graphics) {
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const totalDist = Math.hypot(dx, dy);
        if (totalDist === 0) return;

        const ux = dx / totalDist;
        const uy = dy / totalDist;

        let current = 0;
        while (current < totalDist) {
            const segEnd = Math.min(current + dashLen, totalDist);
            graphics.beginPath();
            graphics.moveTo(p1.x + ux * current, p1.y + uy * current);
            graphics.lineTo(p1.x + ux * segEnd, p1.y + uy * segEnd);
            graphics.strokePath();

            current += dashLen + gapLen;
        }
    }

    /**
     * GameData.SaveData.storageID와 동일한 storageID를 가진 타일들을
     * 하나의 영토로 묶어 외곽 변만 점선으로 렌더링합니다.
     */
   renderTerritoryBorder(mapDatas, options = {}) {
        const playerStorageID = GameData?.saveData?.storageID ?? GameData?.SaveData?.storageID;
        this.graphics.clear();

        if (!playerStorageID || !Array.isArray(mapDatas)) return;

        const {
            color = COLORS.territoryBlue,        // 영토 대표 색상 (하늘색)
            fillAlpha = 0,        // 영토 내부 반투명 색상 농도
            glowAlpha = 0.35,        // 외곽선 아래 깔리는 글로우 투명도
            glowWidth = 8,           // 글로우 두께
            lineWidth = 5,         // 메인 점선 두께
            lineAlpha = 1.0,
            dashLen = 6,
            gapLen = 6, //점선 간격
            insetRatio = 0.94
        } = options;

        const ownedTiles = [];
        const borderSegments = [];

        for (let row = 0; row < mapDatas.length; row++) {
            const rowArr = mapDatas[row];
            if (!Array.isArray(rowArr)) continue;

            for (let col = 0; col < rowArr.length; col++) {
                const tile = rowArr[col];
                if (!tile || tile.storageID !== playerStorageID) continue;

                const pos = axialToPixel(tile.q, tile.r);
                if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number') continue;

                const cx = pos.x;
                const cy = pos.y;
                const corners = this.getHexCorners(cx, cy);

                ownedTiles.push({ cx, cy, corners });

                for (let edge = 0; edge < 6; edge++) {
                    const neighbor = this.getNeighborByEdge(row, col, edge, mapDatas);

                    if (!neighbor || neighbor.storageID !== playerStorageID) {
                        const rawP1 = corners[edge];
                        const rawP2 = corners[(edge + 1) % 6];

                        borderSegments.push({
                            p1: {
                                x: cx + (rawP1.x - cx) * insetRatio,
                                y: cy + (rawP1.y - cy) * insetRatio
                            },
                            p2: {
                                x: cx + (rawP2.x - cx) * insetRatio,
                                y: cy + (rawP2.y - cy) * insetRatio
                            }
                        });
                    }
                }
            }
        }

        // 1. 점령 타일 내부 반투명 면 채우기
        if (fillAlpha > 0 && ownedTiles.length > 0) {
            this.graphics.fillStyle(color, fillAlpha);
            for (const t of ownedTiles) {
                this.graphics.fillPoints(t.corners, true);
            }
        }

        // 2. 외곽 경계 글로우(굵고 반투명한 실선)
        if (glowAlpha > 0 && glowWidth > 0 && borderSegments.length > 0) {
            this.graphics.lineStyle(glowWidth, color, glowAlpha);
            for (const seg of borderSegments) {
                this.graphics.beginPath();
                this.graphics.moveTo(seg.p1.x, seg.p1.y);
                this.graphics.lineTo(seg.p2.x, seg.p2.y);
                this.graphics.strokePath();
            }
        }

        // 3. 최상단 선명한 점선
        if (borderSegments.length > 0) {
            this.graphics.lineStyle(lineWidth, COLORS.white, lineAlpha);
            for (const seg of borderSegments) {
                this.drawDashedSegment(seg.p1, seg.p2, dashLen, gapLen);
            }
        }
    }

    renderResidentBorders(mapDatas, options = {}) {
        const playerStorageID = GameData?.saveData?.storageID ?? GameData?.SaveData?.storageID;
        const graphics = this.residentGraphics;
        graphics.clear();
        if (!Array.isArray(mapDatas)) return;

        const {
            color = COLORS.teamRed,
            fillAlpha = 0,
            glowAlpha = 0, //0.35
            glowWidth = 8,
            lineWidth = 5,
            lineAlpha = 0, //1.0
            dashLen = 6,
            gapLen = 6,
            insetRatio = 0.94
        } = options;

        const residentTiles = [];
        const borderSegments = [];
        const isResidentTile = (tile) => Boolean(
            tile
            && tile.explored
            && tile.storageID
            && tile.storageID !== playerStorageID
            && Array.isArray(tile.pop)
            && tile.pop.length > 0
        );

        for (let row = 0; row < mapDatas.length; row++) {
            const rowArr = mapDatas[row];
            if (!Array.isArray(rowArr)) continue;

            for (let col = 0; col < rowArr.length; col++) {
                const tile = rowArr[col];
                if (!isResidentTile(tile)) continue;

                const { x: cx, y: cy } = axialToPixel(tile.q, tile.r);
                const corners = this.getHexCorners(cx, cy);
                residentTiles.push(corners);

                for (let edge = 0; edge < 6; edge++) {
                    const neighbor = this.getNeighborByEdge(row, col, edge, mapDatas);
                    if (isResidentTile(neighbor) && neighbor.storageID === tile.storageID) continue;

                    const rawP1 = corners[edge];
                    const rawP2 = corners[(edge + 1) % 6];
                    borderSegments.push({
                        p1: { x: cx + (rawP1.x - cx) * insetRatio, y: cy + (rawP1.y - cy) * insetRatio },
                        p2: { x: cx + (rawP2.x - cx) * insetRatio, y: cy + (rawP2.y - cy) * insetRatio }
                    });
                }
            }
        }

        if (fillAlpha > 0) {
            graphics.fillStyle(color, fillAlpha);
            residentTiles.forEach((corners) => graphics.fillPoints(corners, true));
        }
        if (glowAlpha > 0 && glowWidth > 0) {
            graphics.lineStyle(glowWidth, color, glowAlpha);
            borderSegments.forEach(({ p1, p2 }) => {
                graphics.beginPath();
                graphics.moveTo(p1.x, p1.y);
                graphics.lineTo(p2.x, p2.y);
                graphics.strokePath();
            });
        }
        if (borderSegments.length > 0) {
            graphics.lineStyle(lineWidth, COLORS.white, lineAlpha);
            borderSegments.forEach(({ p1, p2 }) =>
                this.drawDashedSegment(p1, p2, dashLen, gapLen, graphics)
            );
        }
    }
}
