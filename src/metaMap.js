import { LanguageData } from './core/translate.js';
import { GameOptions } from './core/option.js';

import { generateRectangularNoiseMap , generateRectangularNoiseMapDatas} from './mapGenerator.js';
import { HEX_SIZE , HexTile, TERRAIN_TYPES } from './HexTile.js';

import { getHexLine , axialToPixel, TerritoryBorderRenderer } from './hexUtils.js';
import { findHexPath } from './pathfinding.js';
import UIScene from './UIscene.js';
import { GameEvents } from './events.js';
import { GameData,  addMenpower, getItem, createTileData, resData } from './core/data.js';
import { createFacilityData } from './core/facilities.js';
import { calculateResourceData } from './core/calculateTurn.js';
import { COLORS } from './core/theme.js';
import { Unit, UNIT_TYPES } from './Unit.js';

export const startX = 200; // 맵 시작 X 오프셋
export const startY = 150; // 맵 시작 Y 오프셋
const WILDLIFE_MOVE_CHANCE = 0.3;

// Odd-R 헥스 그리드용 6방향 오프셋 정의
const ODD_R_DIRECTIONS = {
    even: [
        { q:  1, r:  0 }, // 우측
        { q:  0, r:  1 }, // 우하단
        { q: -1, r:  1 }, // 좌하단
        { q: -1, r:  0 }, // 좌측
        { q: -1, r: -1 }, // 좌상단
        { q:  0, r: -1 }  // 우상단
    ],
    odd: [
        { q:  1, r:  0 }, // 우측
        { q:  1, r:  1 }, // 우하단
        { q:  0, r:  1 }, // 좌하단
        { q: -1, r:  0 }, // 좌측
        { q:  0, r: -1 }, // 좌상단
        { q:  1, r: -1 }  // 우상단
    ]
};


export default class metaMap extends Phaser.Scene {
    constructor() {
        super({ key: 'metaMap' });
        this.prevDistance = 0; // 이전 프레임의 두 손가락 사이 거리 저장
        this.tileMap = new Map(); // (q, r) 키 기반 타일 인스턴스 저장소
        this.fogMap = new Map();
        this.selectedTileKey = null;
    }

    create() {
        this.input.addPointer(2); //멀티터치 활성화
        this.zoomRatio = GameOptions.config.zoomRatio;
         const uiScene = this.scene.get('UIScene');
        const seedName = 'world'+ Math.floor(Math.random()*100000000)
        //this.mapGrid = generateRectangularNoiseMap(12,10, seedName);
        //console.log(`Random Seed: ${seedName}`);
        uiScene.seedName = seedName;

        this.mapDatas = generateRectangularNoiseMapDatas( 12,10, seedName);
     
        //마을 생성
        this.generateVil(4);


        //특정 맵 데이터 좌표를 랜덤으로 고른 후 주변 밝히기
        this.startingPoint = this.randomStartingPoint(['vil', 'field', 'redwood']);
        this.hexTileFogVisible(this.startingPoint.r, this.startingPoint.q);
        this.playerTile = this.startingPoint.playerTile;
        this.playerTile.team =1; 
        GameData.saveData.storageID = this.playerTile.storageID;
        if(Object.keys( this.playerTile.facility).find((key) => this.playerTile.facility[key].type === 'house')){
            //console.log('집이 있음')
            this.playerTile.pop = addMenpower(6);
            this.playerTile.facility.push( createFacilityData( 'mouseFarm') );
        }else{
            this.playerTile.pop = addMenpower(5);
            this.playerTile.facility.push( createFacilityData( 'baseCamp') );
            this.playerTile.facility.push( createFacilityData( 'mouseFarm') );
        }
        
        for(let i = 0; i<this.playerTile.garrison.length ; i++){
            this.playerTile.garrison[i].team = 1;
        }
        resData.addFoods(this.playerTile, [getItem('mouse',10), getItem('wheat',500)]);
        resData.addMiscs(this.playerTile, [getItem('misc',100), getItem('scrapIron',50), getItem('wood',50) ]);
        resData.addWeapons(this.playerTile, [getItem('akm',4), getItem('scar',4), getItem('ammo762',120) ] );
        resData.getRes(GameData.saveData.storageID).pop = addMenpower(4);
        this.centerCameraOnTile(this.startingPoint.r, this.startingPoint.q);
        //uiScene.setTileInfo(this.mapDatas[this.startingPoint.r][this.startingPoint.q])
        

        // 2. 맵 데이터 바탕으로 인스턴스 배치
        this.generateHexMapFromGrid(this.mapDatas);
        this.renderMapFog(this.mapDatas);
        this.units = [];
        this.selectedUnit = null;
        this.loadGarrisonUnits();
        if (this.units.length === 0) this.spawnInitialUnits();
        this.ensureLocalGarrisons();
        this.events.on('unitInspected', (unit) => {
            if (this.doubleClickTimer) {
                this.doubleClickTimer.remove();
                this.doubleClickTimer = null;
            }
            this.selectUnit(null);
            this.selectedTileKey = `${unit.q},${unit.r}`;
            this.updateSelectionOutline(this.tileMap.get(this.selectedTileKey));
            uiScene.renderTileInfo(this.mapDatas[unit.r][unit.q]);
            uiScene.tileInfoContainer.items.setActiveTab('garrison');
        });
        
        // 2. 테두리 렌더러 생성 (scene에 보관해 두고 재사용)
        this.borderRenderer = new TerritoryBorderRenderer(this, HEX_SIZE);

        // 3. 초기 플레이어 영토 테두리 그리기
        this.borderRenderer.renderTerritoryBorder(this.mapDatas);
        this.borderRenderer.renderResidentBorders(this.mapDatas);
        this.selectionOutline = this.add.graphics().setDepth(60);


        // 3. 카메라 드래그 이동 설정
        this.setupCameraControls();

        //this.registry.set('mapDatas', this.mapDatas);

        
        // 2. 타일 클릭 이벤트 수신
        // 더블탭 판정을 위한 시간 제한 (밀리초 단위, 보통 250ms ~ 350ms가 적당)
        const DOUBLE_CLICK_DELAY = 250;
        let dobuleClickedTile = null;
        this.events.on(GameEvents.TILE_CLICKED, (clickedTile) => {
            const selectedKey = `${clickedTile.q},${clickedTile.r}`;
            this.selectedTileKey = selectedKey;
            this.updateSelectionOutline(this.tileMap.get(selectedKey));

            uiScene.renderTileInfo(this.mapDatas[clickedTile.r][clickedTile.q])
            uiScene.renderResourceBar();
            this.onCaptureTile();
            if (!(clickedTile instanceof HexTile)) return;
            // 1. 이미 진행 중인 더블클릭 타이머가 있다면 -> '두 번째 클릭' (더블탭 성공!)
            if (this.doubleClickTimer!=null ) {
                // 타이머를 취소하여 단일 클릭 이벤트가 발생하는 것을 방지
                this.doubleClickTimer.remove();
                this.doubleClickTimer = null;
            
                if (clickedTile.r === dobuleClickedTile.r && clickedTile.q === dobuleClickedTile.q) {
                //console.log(`[Double Tap] 타일 (${clickedTile.q}, ${clickedTile.r}) 더블클릭됨!`);
                
                // 🚀 [여기에 더블탭 시 실행할 로직 작성]
                // 예: 유닛 정보창 열기, 해당 타일로 카메라 즉시 이동 등
                this.centerCameraOnTile(clickedTile.r,clickedTile.q);

                    return;
                }
            }
            

            dobuleClickedTile ={q: clickedTile.q , r:clickedTile.r}
            // 2. 타이머가 없다면 -> '첫 번째 클릭'
            // 일정 시간 동안 두 번째 클릭이 들어오지 않으면 단일 클릭으로 확정하는 타이머 생성
            this.doubleClickTimer = this.time.delayedCall(DOUBLE_CLICK_DELAY, () => {
                
               // console.log(`[Single Click] 타일 (${clickedTile.q}, ${clickedTile.r}) 단일 클릭됨.`);
                
                    // 🚀 [여기에 싱글 클릭 시 실행할 기존 로직 작성]
                    // 예: 이동 경로 표시(Pathfinding), 타일 선택 하이라이트 등
                    //console.log(`클릭한 타일: ${clickedTile.terrain.name} (${clickedTile.q}, ${clickedTile.r})`)
                    
                    
                    this.doubleClickTimer = null;
                    const unit = this.selectedUnit;
                    if (!unit?.isPlayerControlled() || unit.unitData.captureTarget) return;

                    const startQ = unit.q;
                    const startR = unit.r;

                    // 1. A* 길찾기로 유효한 최적 경로 탐색 (물/장애물 회피)
                    const path = findHexPath(startQ, startR, clickedTile.q, clickedTile.r, this.tileMap);

                    if (unit.type === 'wildlife' && path.some((step) => !this.mapDatas[step.r][step.q].explored)) return;

                    if (path.length === 0) {
                        //console.log('이동할 수 없는 경로입니다! (물 또는 장애물)');
                        return;
                    }
                    // 1. 새로운 목적지를 누르면 기존 이동을 즉시 중단
                    if (unit.isMoving) {
                        unit.stopMovement();
                    }
                    //console.log(`이동 경로 타일 개수: ${path.length - 1}칸`);

                    // 유닛 이동 실행
                    unit.moveAlongPath(path, () => {
                    // this.pathVisualizer.showPath(path);
                        if (this.selectedUnit === unit) uiScene.renderTileInfo(this.mapDatas[unit.r][unit.q]);
                        console.log('이동 완료!');
                    });
                
                // 타이머 종료 후 변수 초기화
                this.doubleClickTimer = null;

            }, [], this);

            
        });
        this.events.on(GameEvents.MOVE_POINT, (pos) =>{
            //console.log(`도착한 타일: ${pos.q} ${pos.r}`)
            this.transferGarrisonUnit(pos.unit, pos.previous, pos);
            if (pos.unit?.isPlayerControlled()) this.hexTileFogVisible(pos.r, pos.q);
            this.refreshUnitVisibility();
            this.borderRenderer.renderResidentBorders(this.mapDatas);
            if (uiScene.tileInfoContainer?.visible && uiScene.tileData &&
                ((uiScene.tileData.q === pos.q && uiScene.tileData.r === pos.r) ||
                 (uiScene.tileData.q === pos.previous?.q && uiScene.tileData.r === pos.previous?.r))) {
                uiScene.renderTileInfo(uiScene.tileData);
            }

            //uiScene.setTileInfo(this.mapDatas[pos.r][pos.q])
            
        });
         this.events.on(GameEvents.RENDER_TILE, (data) =>{
            this.mapDatas[data.r][data.q].team = data.team;
            this.renderHexTile( data.r, data.q);
            
        });
        this.registry.events.on(GameEvents.TURN_END, (isTurnEnd=false) =>{
            //데이터 종료 버튼 누를 시 자원 계산
            
            const res = calculateResourceData( this, isTurnEnd);
            this.ensureLocalGarrisons();
            if (isTurnEnd) this.moveWildlife();
            if (isTurnEnd) this.borderRenderer.renderResidentBorders(this.mapDatas);
           
            if(isTurnEnd){
                //턴 종료 시
                //turn ++ 
                console.warn('turnEnd');
            }
            uiScene.renderResourceBar( res, isTurnEnd );
            
        });

        this.events.once('shutdown', () => {
            this.events.off(GameEvents.TILE_CLICKED);
            this.events.off(GameEvents.MOVE_POINT);
            this.events.off('unitInspected');
            this.registry.events.off(GameEvents.TURN_END);
            this.doubleClickTimer =null;
            console.log('GameScene 종료: 타일 클릭 이벤트 리스너 해제됨');
        });
    }
    // 예시 1: 새 타일을 점령했을 때
    onCaptureTile() {
        this.borderRenderer.renderTerritoryBorder(this.mapDatas);
        this.borderRenderer.renderResidentBorders(this.mapDatas);
    }

    spawnUnit(options){
        const tile = this.mapDatas[options.r]?.[options.q];
        if (!tile) return null;
        tile.garrison ??= [];
        const existing = tile.garrison.find((entry) => entry === options || (options.id && entry.id === options.id));
        const unitData = existing ?? { ...options };
        unitData.id ??= `unit_${Math.random().toString(36).slice(2, 10)}`;
        unitData.type ??= 'infantry';
        unitData.team ??= 0;
        unitData.name ??= UNIT_TYPES[unitData.type]?.label ?? unitData.type;
        if (!existing) tile.garrison.push(unitData);
        const unit = new Unit(this, unitData);
        this.units.push(unit);
        this.refreshUnitVisibility();
        return unit;
    }

    loadGarrisonUnits(){
        for (const row of this.mapDatas) {
            for (const tile of row) {
                for (const entry of tile.garrison ?? []) {
                    entry.q = tile.q;
                    entry.r = tile.r;
                    this.spawnUnit(entry);
                }
            }
        }
    }

    ensureLocalGarrisons(){
        for (const row of this.mapDatas) {
            for (const tile of row) {
                tile.garrison ??= [];
                const local = tile.garrison.find((entry) => entry.localGarrison);
                if (tile.localGarrisonDisbanded && !local) continue;
                const members = (tile.pop ?? []).slice(0, 4);
                if (!members.length) {
                    if (!local) continue;
                    tile.garrison.splice(tile.garrison.indexOf(local), 1);
                    const unit = this.units.find((entry) => entry.unitData === local);
                    if (unit) {
                        if (this.selectedUnit === unit) this.selectUnit(null);
                        this.units.splice(this.units.indexOf(unit), 1);
                        unit.destroy();
                    }
                    continue;
                }
                if (local) {
                    local.members = members;
                    local.team = tile.team;
                } else {
                    this.spawnUnit({
                        type: 'squad', name: '지역 주둔군', team: tile.team,
                        q: tile.q, r: tile.r, localGarrison: true, members
                    });
                }
            }
        }
    }

    transferGarrisonUnit(unit, previous, destination){
        if (!unit || !previous) return;
        const source = this.mapDatas[previous.r]?.[previous.q];
        const target = this.mapDatas[destination.r]?.[destination.q];
        if (!source || !target || source === target) return;
        const entry = unit.unitData;
        this.mobilizeLocalSquad(source, entry);
        const index = source.garrison?.indexOf(entry) ?? -1;
        if (index >= 0) source.garrison.splice(index, 1);
        target.garrison ??= [];
        if (!target.garrison.includes(entry)) target.garrison.push(entry);
    }

    mobilizeLocalSquad(source, entry){
        if (entry.localGarrison) {
            for (const person of entry.members ?? []) {
                const residentIndex = source.pop?.indexOf(person) ?? -1;
                if (residentIndex < 0) continue;
                source.pop.splice(residentIndex, 1);
                for (const facility of source.facility ?? []) {
                    if (!Array.isArray(facility.pop)) continue;
                    const index = facility.pop.indexOf(person);
                    if (index < 0) continue;
                    facility.pop.splice(index, 1);
                    if (facility.type === 'house') facility.amount = facility.pop.length;
                }
                person.house = '';
                person.work = '';
            }
            entry.localGarrison = false;
        }
    }

    disbandSquad(tile, entry){
        if (entry?.type !== 'squad' || entry.team !== 1 || !tile?.garrison?.includes(entry)) return false;
        const unit = this.units.find((candidate) => candidate.unitData === entry);
        if (!unit || unit.isMoving) return false;
        if (entry.localGarrison || !tile.garrison.some((candidate) => candidate.localGarrison)) {
            tile.localGarrisonDisbanded = true;
        }
        if (!entry.localGarrison) {
            tile.pop ??= [];
            for (const person of entry.members ?? []) {
                if (!tile.pop.includes(person)) tile.pop.push(person);
            }
        }
        tile.garrison.splice(tile.garrison.indexOf(entry), 1);
        if (this.selectedUnit === unit) this.selectUnit(null);
        this.units.splice(this.units.indexOf(unit), 1);
        unit.destroy();
        return true;
    }

    findDispatchPath(source, target){
        return findHexPath(source.q, source.r, target.q, target.r, this.tileMap, true);
    }

    dispatchCaptureSquad(source, target, unit, path, onArrival){
        const entry = unit.unitData;
        this.mobilizeLocalSquad(source, entry);
        entry.captureTarget = { q: target.q, r: target.r };
        unit.moveAlongPath(path, () => {
            entry.captureTarget = null;
            if (target.team !== 0 && target.team !== 1) {
                entry.name = '분대';
                onArrival?.(false);
                return;
            }
            const index = target.garrison?.indexOf(entry) ?? -1;
            if (index >= 0) target.garrison.splice(index, 1);
            target.pop ??= [];
            for (const person of entry.members ?? []) {
                if (!target.pop.includes(person)) target.pop.push(person);
            }
            target.team = 1;
            target.storageID = GameData.saveData.storageID;
            if (this.selectedUnit === unit) this.selectUnit(null);
            this.units.splice(this.units.indexOf(unit), 1);
            unit.destroy();
            this.renderHexTile(target.r, target.q);
            this.hexTileFogVisible(target.r, target.q);
            onArrival?.(true);
        });
        return unit;
    }

    selectGarrisonUnit(tile, entry){
        if (!tile?.garrison?.includes(entry)) return false;
        if (entry.captureTarget) return false;
        const unit = this.units.find((candidate) => candidate.unitData === entry);
        if (!unit?.isPlayerControlled()) return false;
        if (this.doubleClickTimer) {
            this.doubleClickTimer.remove();
            this.doubleClickTimer = null;
        }
        this.selectUnit(this.selectedUnit === unit ? null : unit);
        this.selectedTileKey = `${tile.q},${tile.r}`;
        this.updateSelectionOutline(this.tileMap.get(this.selectedTileKey));
        return true;
    }

    spawnInitialUnits(){
        const { q, r } = this.startingPoint;
        const nearby = [...this.tileMap.values()]
            .filter((tile) => tile.terrain.isWalkable && this.mapDatas[tile.r][tile.q].explored
                && (tile.q !== q || tile.r !== r))
            .sort((a, b) => (Math.abs(a.q - q) + Math.abs(a.r - r))
                - (Math.abs(b.q - q) + Math.abs(b.r - r)));
        if (nearby.length > 0) {
            const wildlifeTile = nearby.find((tile) => this.mapDatas[tile.r][tile.q].team === 0) ?? nearby[0];
            this.spawnUnit({ type: 'wildlife', team: 0, q: wildlifeTile.q, r: wildlifeTile.r });
        }
    }

    selectUnit(unit){
        this.selectedUnit?.setSelected(false);
        this.selectedUnit = unit?.isPlayerControlled() ? unit : null;
        this.selectedUnit?.setSelected(true);
    }

    refreshUnitVisibility(){
        for (const unit of this.units ?? []) {
            unit.setVisible(Boolean(this.mapDatas[unit.r]?.[unit.q]?.explored));
        }
    }

    moveWildlife(){
        const occupied = new Set();
        for (const unit of this.units ?? []) {
            occupied.add(`${unit.q},${unit.r}`);
            if (unit.nextTile) occupied.add(`${unit.nextTile.q},${unit.nextTile.r}`);
        }
        for (const unit of this.units ?? []) {
            if (unit.type !== 'wildlife' || unit.isMoving || Math.random() >= WILDLIFE_MOVE_CHANCE) continue;
            const neighbors = this.hexTileNeighbors(unit.r, unit.q).filter((tile) =>
                tile && this.tileMap.get(`${tile.q},${tile.r}`)?.terrain.isWalkable
                && !occupied.has(`${tile.q},${tile.r}`)
            );
            if (!neighbors.length) continue;
            const next = Phaser.Utils.Array.GetRandom(neighbors);
            occupied.add(`${next.q},${next.r}`);
            unit.moveAlongPath([{ q: unit.q, r: unit.r }, { q: next.q, r: next.r }], null, { autonomous: true });
        }
    }

    clearSelectedTile(){
        this.selectedTileKey = null;
        this.selectionOutline?.clear();
    }

    updateSelectionOutline(tile){
        if (!this.selectionOutline) return;
        this.selectionOutline.clear();
        if (!tile) return;

        const points = tile.getHexPoints().map((point) =>
            new Phaser.Geom.Point(tile.x + point.x, tile.y + point.y)
        );
        this.selectionOutline.lineStyle(5, COLORS.primaryBlue, 1);
        this.selectionOutline.strokePoints(points, true);
    }

    // 예시 2: 세이브 파일을 불러왔을 때
    onLoadGame() {
        // mapDatas 및 GameData.SaveData 복구 후
        this.borderRenderer.renderTerritoryBorder(this.mapDatas);
        this.borderRenderer.renderResidentBorders(this.mapDatas);
    }



    calculatePath(q,r, airPath=false){
        const path = findHexPath(this.startingPoint.q, this.startingPoint.r, q, r, this.tileMap, airPath);
        
        return path;
    }

    randomStartingPoint(tileTag= ['vil']){
         //특정 맵 데이터 좌표를 랜덤으로 고른 후 주변 밝히기
         let randomQ =0;
         let randomR =0;
         let _playerTile  =null;
         while (true){
            randomR = Phaser.Math.Between(0, this.mapDatas.length-1);// Math.floor(Math.random() * this.mapGrid.length);
            randomQ =Phaser.Math.Between(0, this.mapDatas[0].length-1 );//  Math.floor(Math.random() * this.mapGrid[0].length);
            _playerTile = this.mapDatas[randomR][randomQ];
            //console.log(_playerTile.r,_playerTile.q);
            if(_playerTile !=null){

                if( tileTag.includes(_playerTile.tag)   ){ //|| _playerTile.tag === 'redwood'
                    
                    break;
                }
            }
            
         }
        return {q:randomQ , r:randomR, playerTile:_playerTile}
    }
    generateVil(num = 1){
        for(let n =0;n<num ; n++){
            const vilPoint = this.randomStartingPoint(['vil']);
            const array = this.hexTileRadious(vilPoint.r, vilPoint.q);
           //console.log(array);
            for(let i = 0; i <array.length ; i++){
                if(Math.random()<0.55){
                   const q = array[i].q;
                   const r = array[i].r;
                   //console.log(this.mapDatas[r][q]);
                   this.mapDatas[r][q] = createTileData('vil',r,q);
                }
            }
        }
    }


    ////////////////////////////////////////////////////////////////////////////////////////
    hexTileFogVisible( r, q) {
        //주변도 밝히기
        const array = this.hexTileRadious(r,q);
        for(let i = 0; i <array.length ; i++){
            array[i].explored = true;
        }
        this.renderMapFog(this.mapDatas);
        this.refreshUnitVisibility();
    }
    hexTileNeighbors(r,q){
        const neighbors = [];
        const isOdd = (r % 2 !== 0);
        const directions = isOdd ? ODD_R_DIRECTIONS.odd : ODD_R_DIRECTIONS.even;
        for (const dir of directions) {
            if(r + dir.r >=0 && r+dir.r< this.mapDatas.length &&  q + dir.q >=0 && q + dir.q < this.mapDatas[r].length){
                neighbors.push(this.mapDatas[r + dir.r][q + dir.q])
            }
            
        }

        return neighbors;
    }
    hexTileRadious(r,q){

        const neighbors = this.hexTileNeighbors(r,q);
        neighbors.splice(0,0,this.mapDatas[r][q])
        return neighbors;
    }

    
    clearHexMap(){
        // 기존 타일 인스턴스 제거
        this.tileMap.forEach(tile => {
            tile.destroy();
        });
        this.tileMap.clear();
        this.selectedTileKey = null;
        this.selectionOutline?.clear();
    }
    generateHexMapFromGrid(mapdatas) {
        
        this.clearHexMap();
        for (let r = 0; r < mapdatas.length; r++) { // 행(Row)
            for (let q = 0; q < mapdatas[r].length; q++) { // 열(Column)
                
                
                // 지형 객체 매핑
                const terrainType = mapdatas[r][q];
                const team = mapdatas[r][q].team;
                
                // 화면 위치 계산
                const pos = axialToPixel(q, r);

                // 🔥 HexTile 인스턴스 생성!
                const tileInstance = new HexTile(this, pos.x, pos.y, q, r, terrainType, team );
                
                // Map에 인스턴스 저장 (q, r 키 사용)
                this.tileMap.set(`${q},${r}`, tileInstance);
            }
        }
    }
    renderHexTile( r, q){
       // const terrainId = this.mapdatas[r][q].id;\
        const key = `${q},${r}`;
        const previousTile = this.tileMap.get(key);
        if (previousTile) previousTile.destroy();
        const terrainType = this.mapDatas[r][q];
        const team = this.mapDatas[r][q].team;
        const pos = axialToPixel(q, r);
        const tileInstance = new HexTile(this, pos.x, pos.y, q, r, terrainType, team );
        this.tileMap.set(key, tileInstance);
        if (this.selectedTileKey === key) this.updateSelectionOutline(tileInstance);
    }
    clearFogMap(){
        // 기존 타일 인스턴스 제거
        this.fogMap.forEach(tile => {
            if(tile!=null) tile.destroy();
        });
        this.fogMap.clear();
    }
    renderMapFog(mapdatas){
        this.clearFogMap();
        for (let r = 0; r < mapdatas.length; r++) { // 행(Row)
            for (let q = 0; q < mapdatas[r].length; q++) { // 열(Column)
                const pos = axialToPixel(q, r);
                const explored = mapdatas[r][q].explored;
                if(!explored){
                    const fogInstance = new HexTile(this, pos.x, pos.y, q,r, TERRAIN_TYPES.FOG);
                    this.fogMap.set(`${q},${r}`, fogInstance);
                }else{
                    this.fogMap.set(`${q},${r}`, null);
                }
           
            }
        }
    }



    centerCameraOnTile( r, q,duration = 700) {
        const {x,y} = axialToPixel(q,r);
        //console.log(x,y)

        // 2. 방법 A: 즉시 순간이동 시키기
        //this.cameras.main.centerOn(x, y);

        // 2. 방법 B: 부드럽게 스크롤하며 이동시키고 싶을 때 (Camera Pan 효과)
         this.cameras.main.pan(x, y, duration, 'Power2', false, (camera, progress) => {
             if (progress === 1) {
                 //console.log(`카메라가 타일 (${q}, ${r}) 정중앙에 도달했습니다.`);
             }
         });
    }
    setupCameraControls() {
        // 마우스 드래그로 탐험
        this.input.on('pointermove', (pointer) => {
            if (pointer.isDown) {
                this.cameras.main.scrollX -= (pointer.x - pointer.prevPosition.x);
                this.cameras.main.scrollY -= (pointer.y - pointer.prevPosition.y);
            }
        });
    }
    update() {
        // 두 개의 포인터를 가져옵니다.
        const pointer1 = this.input.pointer1;
        const pointer2 = this.input.pointer2;

        // 2. 두 손가락이 모두 화면을 누르고 있을 때만 실행
        if (pointer1.isDown && pointer2.isDown) {
            // 현재 두 포인터 사이의 거리를 계산 (Phaser.Math 사용)
            const currentDistance = Phaser.Math.Distance.Between(
                pointer1.x, pointer1.y,
                pointer2.x, pointer2.y
            );

            // 이전 거리가 기록되어 있다면 (터치를 시작한 직후 프레임이 아니라면)
            if (this.prevDistance > 0) {
                // 거리의 변화량을 계산 (확대 시 양수, 축소 시 음수)
                const distanceDelta = currentDistance - this.prevDistance;

                // 3. 카메라 줌 값 변경 (0.01은 민감도 조절용 가중치)
                let newZoom = this.cameras.main.zoom + (distanceDelta * this.zoomRatio.ratio);

                // 줌 제한 범위 설정 (최소 0.5배 ~ 최대 3.0배)
                newZoom = Phaser.Math.Clamp(newZoom, this.zoomRatio.min, this.zoomRatio.max);

                this.cameras.main.setZoom(newZoom);
            }

            // 현재 거리를 다음 프레임을 위해 저장
            this.prevDistance = currentDistance;
        } else {
            // 두 손가락 중 하나라도 떼어지면 이전 거리 기록을 초기화
            this.prevDistance = 0;
        }
    }
}
