// src/UIscene.js
import { GameEvents } from './events.js';
import { LanguageData } from './core/translate.js';
import { GameData, resData, storageData, getOwnedInventory } from './core/data.js';
import { createFacilityData } from './core/facilities.js';
import { calculateResourceData, objectCopy, returnMapData } from './core/calculateTurn.js';
import { openPopulationModal, openResourceModal, renderingPercentBar, renderSubModal } from './UIinfoModal.js';
import { makeDeciitonModal, makeTileDecisionModal, SQUAD_CAPACITY } from './UIdecitionModal.js';
import { COLORS, CSS_COLORS } from './core/theme.js';

export const zoomRato = {ratio:0.001, min:0.5, max:2.5};
const BASE_TILE_STORAGE_CAPACITY = 1000;
const TILE_STATUS_BAR_X = 20;
const TILE_STATUS_BAR_WIDTH = 260;
const TILE_INFO_TABS = [
    { id: 'info', label: 'Info' },
    { id: 'facility', label: 'facility' },
    { id: 'garrison', label: 'garrison' }
];

function detachSquadMembers(selection) {
    const people = new Set(selection?.map(({ person }) => person));
    if (!selection?.length || selection.length > SQUAD_CAPACITY ||
        people.size !== selection.length ||
        selection.some(({ person, sourceTile }) =>
            sourceTile.team !== 1 || !sourceTile.pop?.includes(person))) return null;

    for (const { person, sourceTile } of selection) {
        sourceTile.pop.splice(sourceTile.pop.indexOf(person), 1);
        for (const facility of sourceTile.facility ?? []) {
            if (!Array.isArray(facility.pop)) continue;
            const index = facility.pop.indexOf(person);
            if (index < 0) continue;
            facility.pop.splice(index, 1);
            if (facility.type === 'house') facility.amount = facility.pop.length;
        }
        person.house = '';
        person.work = '';
    }
    return [...people];
}

export default class UIScene extends Phaser.Scene {
    constructor() {
        super({ key: 'UIScene' });
    }
    
    create() {
        const gameScene = this.scene.get('GameScene');
        

        this.turn = {year:2053 , day:1,  week:1 };

        // --------------------------------------------------
        // 2. 일시정지 팝업 메뉴 컨테이너 (초기에는 숨김)
        // --------------------------------------------------
        this.make_pauseManuContainer();

        this.make_resourceBar();
        this.make_tileInfo();
        this.make_subTileInfo();

        makeDeciitonModal( this, '',
            {titleMessage:LanguageData.getText('txt_welcome'), infoMessage: LanguageData.getText( 'txt_welcomeInfo') })

        this.subTileInfoContainerArray= [];
        //ConfirmModal( this, 0,0, LanguageData.getText( 'txt_welcomeInfo'))
        
        //this.registry.events.emit(GameEvents.TURN_END, false);

        //턴 계산
        this.calculateData();

        this.captureButton = this.makeButton( this.scale.width/2, this.scale.height-140,180,60,'captureTheSector',{color:COLORS.primaryBlue}).setDepth(20);
        this.captureButton.setVisible(false);
        this.endTurnButton = this.makeButton( this.scale.width/2, this.scale.height-60,200,60,'EndTurn').setDepth(20);
        this.endTurnButton.on('pointerdown', () => {
            //턴 넘김
             this.turnRepeat();
             return;
            this.turnEnd();
        }); 

         // 반복 실행할 타이머 변수를 초기화합니다.
        this.repeatTimer = null;

        // 스페이스바를 누를 때마다 실행되는 이벤트
        this.input.keyboard.on('keydown-SPACE', () => {
            this.turnRepeat()
        });
        

        // 방향키(위) 또는 W키를 눌렀을 때
        this.input.keyboard.on('keydown-UP', () => { /* 위쪽 이동 */ });
        this.input.keyboard.on('keydown-W', () => { /* 위쪽 이동 */ });
        this.input.keyboard.on('keydown-ENTER', () => { /* 확인 */ });
        
        // --------------------------------------------------
        // 3. registry 이벤트 수신
        // --------------------------------------------------
        this.registry.events.on(GameEvents.GAME_PAUSE, (isPaused) => {
            this.pauseMenuContainer.setVisible(isPaused);
        }, this);

        this.events.once('shutdown', () => {
            this.registry.events.off(GameEvents.TURN_END);
            this.registry.events.off(GameEvents.GAME_PAUSE);
            this.subTileInfoContainer = null;
            this.tileInfoContainer = null;
            this.decisionContainer = null
        });
        //color data.team >1 ? COLORS.teamRed :  COLORS.primaryBlue 
    }
    turnRepeat(){
        if (this.repeatTimer) {
            // 1. 이미 타이머가 돌고 있다면 중단 및 초기화
            this.repeatTimer.remove();
            this.repeatTimer = null;
            //console.log('반복 중단');
            this.endTurnButton.nameText.setText(`⏸ ${'EndTurn' }`);
        } else {
            // 2. 타이머가 없다면 0.3초(300ms)마다 반복 시작
           //console.log('반복 시작');
            this.endTurnButton.nameText.setText(`▶ ${'EndTurn' }`);
            // (선택) 누르자마자 즉시 1번 실행하고 싶다면 아래 줄 주석 해제
            
            this.repeatTimer = this.time.addEvent({
                delay: 700,                // 
                callback: this.turnEnd,   // 반복 실행할 함수
                callbackScope: this,       // 함수 내부에서 this를 씬(Scene)으로 유지
                loop: true                 // 무한 반복
            });
        }
    }
    
    make_tileDecisionInfo(titleMessage, infoMessage, onConfirm =null , onConfirm2=null){
        makeTileDecisionModal(this, titleMessage, infoMessage,onConfirm, onConfirm2);
    }

    make_subTileInfo(){
        //서브 타일 항목
        this.subTileInfoContainer  = this.add.container(this.scale.width/2, this.scale.height/2).setDepth(10);
        const fontStyle ={
            fontFamily:'Arial',
            fontSize: '24px',
            fill: CSS_COLORS.white,
            padding:{ x: 2, y: 2 },
            wordWrap: {
                width: 280, // 줄바꿈이 일어날 최대 가로 너비 (픽셀)
                useAdvancedWrap: true // 한글/영문 단어 단위 줄바꿈 세부 설정 (선택 사항)
            }
        } 

        const startX = 340-this.scale.width/2;
        const startY = 150-this.scale.height/2;
        const menuBg = this.add.rectangle(startX,startY,300,400,COLORS.modalSurface,0.7).setStrokeStyle(2,COLORS.white)
        .setInteractive().setOrigin(0); // 뒤쪽 인게임 클릭 차단;
        menuBg.on('pointerdown', () => {
            //this.subTileInfoContainer.setVisible(false);
        });
        // 어두운 반투명 배경 레이어 (화면 전체 덮기)
        const overlay = this.add.rectangle(320, 0, this.scale.width, this.scale.height, COLORS.black, 0.1)
        .setInteractive({ useHandCursor: true });
        overlay.on('pointerdown', () => {
            this.subTileInfoContainer.setVisible(false);
            
        }); 
        const titleTxt = this.add.text(startX+10,startY+10, 'title' ,fontStyle).setOrigin(0);

        const infoTxt = this.add.text(startX+10, startY+ 160, 'info', fontStyle).setOrigin(0).setFontSize(20);
        
        const resourceTxt = this.add.text(startX+10,startY+50, 'Resource: ' ,fontStyle).setOrigin(0).setFontSize(16);
        const bar = this.add.graphics();
        
        const btDel = this.makeButton(startX+150, startY+360, 240,50, LanguageData.getText('demolition'));
        const btUp = this.makeButton(startX+270,startY +110, 40,40, '+');
        const btDown = this.makeButton(startX +30,startY +110, 40,40, '-');
        const laborTxt = this.add.text(startX+150, startY +110 , `${LanguageData.getText('labor')}: 0`, {
            fontFamily:'Arial',
            fontSize: '24px',
            fill: CSS_COLORS.white,
            align:'center',
            padding:{ x: 2, y: 2 }
        } ).setOrigin(0.5);

        this.subTileInfoContainer.add( [ overlay, menuBg, titleTxt, infoTxt, resourceTxt, bar , btDel, btUp, btDown, laborTxt]);
        this.subTileInfoContainer.items={
            titleText:titleTxt,
            infoText:infoTxt,
            resourceText:resourceTxt,
            bar:bar,
            startX:startX,
            startY:startY,
            laborText:laborTxt,
            btUp:btUp,
            btDown:btDown,
            btDel:btDel
        }
        this.subTileInfoContainer.setVisible(false);

    }
    renderSubTileInfo(data, isVisible=false, isReadOnly=false){
        if(isVisible){
             renderSubModal( this, data, isReadOnly);
        }else{
            if(this.subTileInfoContainer) {
                this.subTileInfoContainer.destroy();
                this.subTileInfoContainer=null;
            }         
        }
        return;
        
    }

    renderPercentageBar(bar,data, startX, startY, width, height=10){
        const amount = data.state=='building'? data.buildTime : data.amount;
        const maxAmount= data.state=='building'? data.maxBuildTime : data.maxAmount;

        const percentage = amount / maxAmount ?? 0 // 비율 계산 (0 ~ 1)    
        bar.clear();        
        bar = this.add.graphics();
        bar.fillStyle(COLORS.progressTrack, 1); // 어두운 회색 배경
        bar.fillRect(startX, startY, width, height);
        // [잔여량 게이지 상자] 게이지가 차오르는 색상 (예: 녹색 COLORS.progressGreenLegacy)
        if (percentage > 0) {
            bar.fillStyle(COLORS.progressGreenLegacy, 1); 
            bar.fillRect(startX, startY, width * percentage, height);
        }
        return {bar:bar, amount:amount, maxAmount:maxAmount, percentage:percentage};
    }
    
    make_tileInfo(){
        this.tileInfoContainer = this.add.container(this.scale.width/2, this.scale.height/2).setDepth(10);
        const fontStyle ={
            fontFamily:'Arial',
            fontSize: '24px',
            fill: CSS_COLORS.white,
            padding:{ x: 2, y: 2 }
        }
        const startX = 30-this.scale.width/2;
        const startY = 40-this.scale.height/2;
        const menuBg = this.add.rectangle(startX+150,20,300,this.scale.height-60,COLORS.modalSurface,0.7).setStrokeStyle(2,COLORS.white)
        .setInteractive(); // 뒤쪽 인게임 클릭 차단;

        const sX =startX+21;
        const sY =startY+34;
        const points = [];
        const HEX_SIZE = 36;
        for (let i = 0; i < 6; i++) {
            const angleDeg = 60 * i - 30;
            const angleRad = (Math.PI / 180) * angleDeg;
            points.push(new Phaser.Geom.Point(
               sX+ HEX_SIZE * Math.cos(angleRad),
               sY+ HEX_SIZE * Math.sin(angleRad)
            ));
        }
        const textureToUse ='tile_fog';
        const tileImage = this.add.sprite(sX, sY, textureToUse).setOrigin(0.5).setScale(0.5);;
        
        const targetHeight = HEX_SIZE * 2;
        const scale = targetHeight / tileImage.height;
        tileImage.setScale(scale);
        
        const bgGraphics = this.add.graphics();
        bgGraphics.fillStyle(COLORS.white, 0);
        bgGraphics.lineStyle(2, COLORS.white, 1);
        bgGraphics.fillPoints(points, true);
        bgGraphics.strokePoints(points, true);


        const returnButton = this.makeButton(sX, sY , 50,50, '<')
        returnButton.bg.setVisible(false);
        returnButton.nameTxt.setFontSize(36);
        returnButton.on('pointerdown', () => {
            this.tileInfoContainer.setVisible(false);
            this.scene.get('metaMap')?.clearSelectedTile();
            this.tileData = null;
        });

        

        const titleTxt = this.add.text(startX+55,sY-12, 'title' ,fontStyle).setOrigin(0);
        const tabY = startY+87;
        const contentY = startY+120;
        const panelHeight = this.scale.height-200;
        const infoContainer = this.add.container(startX, contentY);
        const infoBg = this.add.rectangle(10, 10, 280, panelHeight, COLORS.modalSurface, 0.7).setStrokeStyle(2,COLORS.white).setOrigin(0);
        const radTxt = this.add.text(20, 18, 'Rad:', fontStyle).setOrigin(0).setFontSize(18);
        const radBar = this.add.graphics();
        const popTxt = this.add.text(20, 68, 'Pop:', fontStyle).setOrigin(0).setFontSize(18);
        const popBar = this.add.graphics();
        const storageTxt = this.add.text(20, 118, '저장 공간:', fontStyle).setOrigin(0).setFontSize(18);
        const storageBar = this.add.graphics();
        const facilitySummary = this.add.text(20, 175, '시설', {
            ...fontStyle, fontSize: '18px', wordWrap: { width: 255, useAdvancedWrap: true }
        }).setOrigin(0);
        infoContainer.add([infoBg, radTxt, radBar, popTxt, popBar, storageTxt, storageBar, facilitySummary]);

        const facilityContainer = this.add.container(startX, contentY);
        const facilityBg = this.add.rectangle(10, 10, 280, panelHeight, COLORS.modalSurface, 0.7).setStrokeStyle(2,COLORS.white).setOrigin(0);
        const facilityTxt = this.add.text(20, 15, LanguageData.getText('facility'), fontStyle).setOrigin(0);
        const facilitySlot = this.add.text(280,15, 'slot 1/5', fontStyle).setOrigin(1,0).setAlign('right').setFontSize(16);
        const facilitySlotBar = this.add.graphics();
        facilitySlotBar.fillStyle(COLORS.progressTrack, 1).fillRect(180, 47, 100, 8);
        facilityContainer.add([facilityBg,facilityTxt,facilitySlot,facilitySlotBar]);

        const garrisonContainer = this.add.container(startX, contentY);
        const garrisonBg = this.add.rectangle(10,10,280,panelHeight, COLORS.modalSurface, 0.7).setStrokeStyle(2,COLORS.white).setOrigin(0);
        const garrisonTxt = this.add.text(20, 15, LanguageData.getText('garrison'), fontStyle).setOrigin(0);
        garrisonContainer.add([garrisonBg,garrisonTxt]);

        const tabButtons = [];
        const tabGap = 5;
        const tabWidth = (280 - tabGap * (TILE_INFO_TABS.length - 1)) / TILE_INFO_TABS.length;
        const tabContainers = { info: infoContainer, facility: facilityContainer, garrison: garrisonContainer };
        const setActiveTab = (tabId) => {
            this.tileInfoContainer.items.activeTab = tabId;
            Object.entries(tabContainers).forEach(([id, panel]) => panel.setVisible(id === tabId));
            tabButtons.forEach((button, index) => {
                button.bg.setFillStyle(TILE_INFO_TABS[index].id === tabId ? COLORS.primaryBlue : COLORS.card);
            });
        };
        TILE_INFO_TABS.forEach((tab, index) => {
            const label = tab.id === 'info' ? tab.label : LanguageData.getText(tab.label);
            const button = this.makeButton(
                startX + 10 + index * (tabWidth + tabGap) + tabWidth / 2,
                tabY,
                tabWidth,
                34,
                label,
                { color: tab.id === 'info' ? COLORS.primaryBlue : COLORS.card }
            );
            button.nameTxt.setFontSize(15);
            button.on('pointerdown', () => setActiveTab(tab.id));
            tabButtons.push(button);
        });

        const facilityList = [];
        const garrisonList = [];
        this.tileInfoContainer.items ={
            titleText :titleTxt,
            bar:radBar,
            radText:radTxt,
            popBar,
            popText:popTxt,
            infoText:storageTxt,
            storageBar,
            facilitySummary,
            facilityList: facilityList,
            garrisonList: garrisonList,
            tabButtons,
            tabContainers,
            setActiveTab,
            activeTab: 'info',
            facilityContainer: facilityContainer,
            garrisonContainer: garrisonContainer,
            slotText:facilitySlot,
            slotBar:facilitySlotBar,
            startX: startX,
            startY: startY,
            tileImage : tileImage,
            facilityText:facilityTxt,
            garrisonText:garrisonTxt
        }
        this.tileInfoContainer.add([menuBg,infoContainer,facilityContainer,garrisonContainer,...tabButtons,tileImage,bgGraphics,returnButton,titleTxt]);
        setActiveTab('info');

        this.tileInfoContainer.setVisible(false);//기본값 안보이게
    }
    

    make_tileInfoContainer(team, data, startX, startY, bgColor =null){
        //타일 내 설치된 시설 혹은 주둔군 버튼
        const width = 270;
        const height = 60;
        const container = this.add.container(startX,startY).setInteractive({ 
            hitArea: new Phaser.Geom.Rectangle(0,0,width, height), 
            hitAreaCallback: Phaser.Geom.Rectangle.Contains,
            useHandCursor: true // 컨테이너에 직접 커서 설정
        });
        
       
        //container.input.topOnly = true; 

        const fontStyle ={
            fontFamily:'Arial',
            fontSize: '16px',
            fill: CSS_COLORS.white,
            padding:{ x: 2, y: 2 }
        }
        const fontStyleR ={
            fontFamily:'Arial',
            fontSize: '20px',
            fill: CSS_COLORS.white,
            padding:{ x: 2, y: 2 }
        }
        
        const bgcolor = data.team? ( data.team >1 ? COLORS.teamRed :  COLORS.primaryBlue  ) : ( COLORS.modalSurface ); 
        const bg = this.add.rectangle(0,0, width,height, (bgColor!=null? bgColor :bgcolor) , 0.7).setStrokeStyle(2,COLORS.white).setOrigin(0);
        
        let num = '';
        if(data.isWorkable ) num = `(${data.labor}/${data.maxLabor})`;
        if(data.type == 'house') num = `(+${data.maxAmount})`;
        let name =`${ LanguageData.getText(data.tag ?? data.name ?? data.type ?? '유닛')} ${ num }`
        const nameTxt = this.add.text(40,5, name , fontStyle).setOrigin(0).setFontSize(18);

        let text = `${data.type} ${data.resource? ': '+data.resource :''}`;
        if(data.amount){
            text = `${data.type} ${data.amount}/${data.maxAmount} (${Math.ceil(data.amount/data.maxAmount*100)}%)`;
        }
        if(data.work){
            if(data.work.amount > data.amount){
                text =`Work: ${data.work.tag} - ${data.work.amount}/${data.work.maxAmount} (${Math.ceil(data.work.amount/data.work.maxAmount*100)}%)`;
            }else{
                text = `${data.work.tag} ${data.amount}/${data.maxAmount} (${Math.ceil(data.amount/data.maxAmount*100)}%)`;
                
            }
        }else{
            
            
        }
        const infoTxt = this.add.text(40,25,text, fontStyle).setOrigin(0);

        const slotTxt = this.add.text(width-5, 5, data.slot!=null? `slot: ${data.slot}`:'', fontStyle).setOrigin(1,0).setAlign('right').setFontSize(16);

        const icon = this.add.image(4,12,'icon').setOrigin(0);

        let bar = this.add.graphics();
        let barData = this.renderPercentageBar(bar, data.work? (data.work.amount > data.amount ? data.work : data ) : data , 0,height-10, width, 10)
        bar = barData.bar;
       

        container.add([bg,nameTxt,infoTxt,slotTxt, icon, bar]);
        container.bar = bar;
        container.itemData = data;
        container.nameText = nameTxt;
        container.infoText = infoTxt;
        container.slotText = slotTxt;
        return container;
    }

    clearTileInfoList(){
         const items = this.tileInfoContainer.items;

        for(let i = 0; i<items.facilityList.length; i++){
            items.facilityContainer.remove(items.facilityList[i], true);
            items.facilityList[i].destroy();
        }
        items.facilityList = [];

        for(let i = 0; i<items.garrisonList.length; i++){
            items.garrisonContainer.remove(items.garrisonList[i], true);
            items.garrisonList[i].destroy();
        }
        items.garrisonList = [];

        //this.renderSubTileInfo(null,false);
    }
    renderTileInfoList(tileData ){
        this.clearTileInfoList();
        this.captureButton.setVisible(false);
        const items = this.tileInfoContainer.items;
        //console.log(tileData.pop)
        
        const height = 70;
       if(tileData.facility.length>=0){
            for(let i= 0; i<tileData.facility.length ; i++){

                const data = tileData.facility[i];

                const container = this.make_tileInfoContainer(tileData.team, data, 15, i*70 +height);
                 container.on('pointerdown', () => {
                    //서브항목 호출
                    
                    //if(tileData.team!=1) return;
                    this.calculateData();
                    this.renderSubTileInfo(data, true, tileData.team!=1);
                    this.forceUpdateTileInfo();
                    this.renderResourceBar();
                });
                items.facilityList.push(container);
                items.facilityContainer.add(container);
            
            }

            const metaMap = this.scene.get('metaMap');
            let obj = { tag:'addFacility', type:'', add:'facility'};
            let color = COLORS.primaryBlue;
            const usedSlots = tileData.facility.reduce(
                (total, facility) => total + (Number(facility.slot) || 0),
                0
            );
            const maxSlots = Number(tileData.slot) || 0;
            if(tileData.team<1){
                
                obj = { tag:'captureTheSector', type:'', conquest:true};
                color = COLORS.primaryBlue;
                //지역 점령
                 this.captureButton.setVisible(true);
                 this.captureButton.nameText.setText(LanguageData.getText('txt_capture'));
                 this.captureButton.bg.setFillStyle( color )
                 this.captureButton.off('pointerdown');
                 this.captureButton.on('pointerdown', ()=>{
                    const confirm2 = ()=>{ };
                    const confirm1 = (selection)=>{
                        if (tileData.team !== 0 || metaMap.units.some(({ unitData }) =>
                            unitData.captureTarget?.q === tileData.q && unitData.captureTarget?.r === tileData.r)) {
                            console.warn('이미 점령되었거나 분대가 파견 중입니다.');
                            return false;
                        }
                        const dispatches = [];
                        const squads = new Set();
                        for (const { sourceTile: source, squad } of selection ?? []) {
                            const unit = metaMap.units.find((candidate) => candidate.unitData === squad);
                            if (squads.has(squad) || source.team !== 1 || !source.garrison?.includes(squad) ||
                                squad.type !== 'squad' || squad.team !== 1 || squad.captureTarget || !unit || unit.isMoving) return false;
                            squads.add(squad);
                            const route = metaMap.findDispatchPath(source, tileData);
                            if (route.length < 2) {
                                console.warn('파견 경로가 없습니다.');
                                return false;
                            }
                            dispatches.push({ source, unit, route });
                        }
                        if (!dispatches.length) return false;
                        const fuelCost = dispatches.reduce((total, { route }) => total + Math.max(0, route.length - 1), 0);
                        if (GameData.saveData.fuel < fuelCost) {
                            console.warn('연료가 부족합니다.');
                            return false;
                        }
                        GameData.saveData.fuel -= fuelCost;
                        for (const dispatch of dispatches) {
                            metaMap.dispatchCaptureSquad(dispatch.source, tileData, dispatch.unit, dispatch.route, () => {
                                this.calculateData();
                                this.forceUpdateTileInfo();
                                this.renderResourceBar();
                            });
                        }
                        this.calculateData();
                        this.forceUpdateTileInfo();
                        this.renderResourceBar();

                        this.turnEnd();
                    };
                    const message = '파견할 기존 분대를 여러 개 선택하세요.';
                    makeDeciitonModal(this, 'capture', {
                        titleMessage: LanguageData.getText('txt_capture'),
                        infoMessage: message,
                        getDispatchCost: (selection) => {
                            let cost = 0;
                            for (const { sourceTile } of selection) {
                                const route = metaMap.findDispatchPath(sourceTile, tileData);
                                if (route.length < 2) return null;
                                cost += Math.max(0, route.length - 1);
                            }
                            return cost;
                        }
                    }, confirm1, confirm2);
                })
            }
            else if(tileData.team>1){
                obj = { tag:'attack', type:'', conquest:true};
                color =COLORS.attackRed;
                this.captureButton.setVisible(true);
                this.captureButton.nameText.setText(LanguageData.getText('txt_attack'));
                this.captureButton.bg.setFillStyle(color);
                this.captureButton.off('pointerdown');
                this.captureButton.on('pointerdown', ()=>{
                    const path = metaMap.calculatePath(tileData.q, tileData.r, true);
                    const confirm2 = ()=>{
                        this.captureButton.setVisible(false);
                    };
                    const confirm1 = ()=>{
                        this.captureButton.setVisible(false);
                        if(Math.random() < 0.4){
                            console.warn('attack failed');
                        }else{
                            tileData.team = 1;
                            GameData.saveData.fuel -= path.length;
                            for(const defender of tileData.garrison){
                                defender.team = 1;
                            }
                            metaMap.renderHexTile(tileData.r, tileData.q);
                            metaMap.hexTileFogVisible(tileData.r, tileData.q);
                        }
                        this.forceUpdateTileInfo();
                        this.renderResourceBar();
                        this.turnEnd();
                    };
                    const dec = this.make_tileDecisionInfo(
                        LanguageData.getText('txt_attack'),
                        `${LanguageData.getText('txt_attackinfo')}\n\n Fuel: -${path.length}`,
                        confirm1, confirm2);
                    dec.items.btA.nameTxt.setText(LanguageData.getText('attack_auto'));
                    dec.items.btB.nameTxt.setText(LanguageData.getText('attack_manual'));
                });
            }
            else{
                if (usedSlots < maxSlots) {
                    const addFacilityBt = this.make_tileInfoContainer(tileData.team, obj,
                    15, tileData.facility.length*70 + height,
                    color);
                    addFacilityBt.on('pointerdown', () => {
                        if(tileData.team==1){
                            if(addFacilityBt.itemData !=null){
                                this.renderSubTileInfo(addFacilityBt.itemData, true, tileData.team!=1);
                            }
                            this.forceUpdateTileInfo();
                            this.renderResourceBar();
                        }
                    });
                    items.facilityList.push(addFacilityBt);
                    items.facilityContainer.add(addFacilityBt);
                }
            }
                
            
           
            
        }
        if(tileData.garrison.length>=0){
            if(tileData.garrison.length === 0){
                const emptyText = this.add.text(20, 58, '주둔군 없음', {
                    fontFamily: 'Arial', fontSize: '18px', fill: CSS_COLORS.white
                }).setOrigin(0);
                items.garrisonList.push(emptyText);
                items.garrisonContainer.add(emptyText);
            }
            for(let i= 0; i<tileData.garrison.length ; i++){

                const data = tileData.garrison[i];

                const container = this.make_tileInfoContainer(tileData.team, data, 15, i*70 +55);
                const metaMap = this.scene.get('metaMap');
                const selected = metaMap.selectedUnit?.unitData === data;
                container.nameText.setText(data.name ?? data.tag ?? data.type ?? '유닛');
                const members = data.type === 'squad' ? ` · ${data.members?.length ?? 0}/${SQUAD_CAPACITY}명` : '';
                container.infoText.setText(`팀 ${data.team ?? 0}${members}${selected ? ' · 선택됨' : ''}`);
                if (selected) container.nameText.setColor(CSS_COLORS.selectionYellow);
                if ((data.team ?? 0) === 1 && data.type !== 'wildlife') {
                    container.on('pointerdown', () => {
                        if (metaMap.selectGarrisonUnit(tileData, data)) this.renderTileInfo(tileData);
                    });
                }
                
                items.garrisonList.push(container);
                items.garrisonContainer.add(container);
            
            }
            if (tileData.team === 1) {
                const metaMap = this.scene.get('metaMap');
                const selectedSquad = tileData.garrison.find((entry) =>
                    entry.type === 'squad' && entry.team === 1 && metaMap.selectedUnit?.unitData === entry
                );
                let y = tileData.garrison.length ? 85 + tileData.garrison.length * 70 : 105;
                if (selectedSquad) {
                    const disbandButton = this.makeButton(150, y, 240, 40, '소집 해체', { color: COLORS.modalSurface });
                    disbandButton.on('pointerdown', () => {
                        if (!metaMap.disbandSquad(tileData, selectedSquad)) return;
                        this.calculateData();
                        this.forceUpdateTileInfo();
                        this.renderResourceBar();
                    });
                    items.garrisonList.push(disbandButton);
                    items.garrisonContainer.add(disbandButton);
                    y += 45;
                }
                const addButton = this.makeButton(150, y, 240, 40, '주둔군 추가', { color: COLORS.primaryBlue });
                addButton.on('pointerdown', () => {
                    makeDeciitonModal(this, 'garrison', {
                        titleMessage: '주둔군 추가',
                        infoMessage: '현재 타일에서 분대원을 선택하세요.',
                        sourceTile: tileData
                    }, (selection) => {
                        if (tileData.team !== 1) return false;
                        const members = detachSquadMembers(selection);
                        if (!members) return false;
                        metaMap.spawnUnit({
                            type: 'squad', name: '분대', team: 1,
                            q: tileData.q, r: tileData.r, members
                        });
                        this.calculateData();
                        this.forceUpdateTileInfo();
                        this.renderResourceBar();
                    }, () => {});
                });
                items.garrisonList.push(addButton);
                items.garrisonContainer.add(addButton);
            }
        }

    }
    forceUpdateTileInfo(){
        //this.calculateData();
        if(this.tileData){
           // this.renderSubTileInfo(null,false);
            const metaMap = this.scene.get('metaMap');
            metaMap.events.emit(GameEvents.TILE_CLICKED, {r:this.tileData.r, q:this.tileData.q} );
            
        }
    }
    renderTileInfo(tileData){
        if(!this.tileInfoContainer) return
        
        this.tileInfoContainer.setVisible(true);
        const isNewTile = !this.tileData || this.tileData.q !== tileData.q || this.tileData.r !== tileData.r;
        if(this.tileData!=null ){
            if(this.tileData.q == tileData.q  && this.tileData.r == tileData.r){

            }else{
                //같은 좌표가 아니면 창 종료
                this.renderSubTileInfo(null,false);
            }
        }
        this.tileData = tileData;
        const metaMap = this.scene.get('metaMap');
        metaMap.tileMap.get(`${tileData.q},${tileData.r}`)?.updateFacilitySlots(tileData.facility);
        const items = this.tileInfoContainer.items;
        if(isNewTile) items.setActiveTab('info');
        //디버그
        //console.log(tileData.res);
        const drawStatusBar = (bar, y, amount, maxAmount, fillColor = COLORS.progressGreenLegacy) => {
            const ratio = maxAmount > 0 ? amount / maxAmount : 0;
            bar.clear();
            bar.fillStyle(COLORS.progressTrack, 1).fillRect(TILE_STATUS_BAR_X, y, TILE_STATUS_BAR_WIDTH, 10);
            if (ratio > 0) {
                bar.fillStyle(fillColor, 1).fillRect(
                    TILE_STATUS_BAR_X,
                    y,
                    TILE_STATUS_BAR_WIDTH * Math.min(Math.max(ratio, 0), 1),
                    10
                );
            }
            return ratio;
        };
        const maxRad = 10;
        const radRatio = drawStatusBar(items.bar, 43, Number(tileData.rad) || 0, maxRad, COLORS.progressOver);
        items.radText.setText(`오염도: ${tileData.rad}/${maxRad} (${Math.ceil(radRatio * 100)}%)`);


        if(tileData.explored && tileData.tag != 'empty'){

            if(items.tileImage)  items.tileImage.setTexture(`tile_${tileData.tag}` ?? 'tile_fog');

            items.titleText.setText( 
                `${LanguageData.getText( tileData.tag)} (${tileData.q},${tileData.r}) ` ); //${tileData.team>0? 'team '+tileData.team :''}
            
            const res = tileData; //resData.getRes( tileData.storageID) //
            //console.log(tileData)
            const house = res.house;
            const men = res.pop.length;
            const nonHouse = men - house;
            items.popBar.clear();

            const populationRatio = drawStatusBar(
                items.popBar,
                93,
                men,
                house,
                house > 0 && men > house ? COLORS.teamRed : COLORS.progressGreenLegacy
            );

           
            if(nonHouse>0){
                items.popText.setText(`인구: ${men}명 · 주거 ${house}명 · 노숙 ${nonHouse}명`);
            }else if(men<=0){
                items.popText.setText('인구: 0명 · 주거 0명');
            }
            else{
                items.popText.setText(`인구: ${men}명 · 주거 ${house}명 (${Math.ceil(populationRatio * 100)}%)`);
            }
            
            
            this.renderTileInfoList( tileData);
            
            let num = 0;
            for(let i = 0; i <tileData.facility.length; i++){ if(tileData.facility[i].slot!=null) num+= tileData.facility[i].slot }
            let maxNum = tileData.slot;
            items.facilityText.setText( `${LanguageData.getText('facility')}`  );
            items.slotText.setText(`slot: ${num}/${maxNum}`)
            const slotRatio = maxNum > 0 ? Phaser.Math.Clamp(num / maxNum, 0, 1) : 0;
            items.slotBar.clear();
            items.slotBar.fillStyle(COLORS.progressTrack, 1).fillRect(180, 35, 100, 8);
            if (slotRatio > 0) {
                items.slotBar.fillStyle(num > maxNum ? COLORS.teamRed : COLORS.progressGreenLegacy, 1)
                    .fillRect(180, 35, 100 * slotRatio, 8);
            }
            const tileInventory = tileData.res ?? { foods: [], weapons: [], miscs: [] };
            const storedAmount = ['foods', 'weapons', 'miscs'].reduce((total, type) =>
                total + (tileInventory[type] ?? []).reduce((sum, item) => sum + Math.max(0, Number(item.num) || 0), 0), 0);
            const storageCapacity = BASE_TILE_STORAGE_CAPACITY + tileData.facility.reduce((total, facility) => {
                if (facility.state !== 'active') return total;
                const capacity = facility.type === 'storage'
                    ? Number(facility.storageCapacity ?? facility.maxAmount) || 0
                    : Number(facility.storageCapacity) || 0;
                return total + capacity;
            }, 0);
            const storageRatio = storageCapacity > 0 ? storedAmount / storageCapacity : 0;
            items.infoText.setText(`저장 공간: ${storedAmount}/${storageCapacity}`);
            const storageColor = storageRatio > 1 ? COLORS.teamRed : storageRatio >= 0.75 ? COLORS.progressYellow : COLORS.progressGreenLegacy;
            drawStatusBar(items.storageBar, 143, storedAmount, storageCapacity, storageColor);

            const buildingCount = tileData.facility.filter((facility) => facility.state === 'building').length;
            const activeCount = tileData.facility.filter((facility) => facility.state === 'active').length;
            const usedSlots = tileData.facility.reduce((total, facility) => total + (Number(facility.slot) || 0), 0);
            const facilityNames = [...new Set(tileData.facility.map((facility) => LanguageData.getText(facility.tag)))];
            const facilityPreview = facilityNames.length ? facilityNames.slice(0, 4).join(', ') : '없음';
            const moreCount = Math.max(0, facilityNames.length - 4);
            items.facilitySummary.setText(
                `시설: ${tileData.facility.length}개 · 가동 ${activeCount} · 건설 ${buildingCount}\n슬롯: ${usedSlots}/${Number(tileData.slot) || 0}\n${facilityPreview}${moreCount ? ` 외 ${moreCount}종` : ''}`
            );
        }else{
            //미탐험지역
            this.captureButton.setVisible(false)
            items.titleText.setText(`미탐험지역`)
            items.facilityText.setText( `${LanguageData.getText('facility')} `  );
            items.infoText.setText('');
            items.facilitySummary.setText('');
            drawStatusBar(items.bar, 43, 0, maxRad);
            drawStatusBar(items.popBar, 93, 0, 0);
            drawStatusBar(items.storageBar, 143, 0, 0);
            this.clearTileInfoList();
        }
        
    }
    renderResourceBar( delta =null, turnEnd =false ){
        const ctn = this.resourceContainer;
        const manpower = {baby:0, child:0, adult:0, house:0 }
        //ctn.manPowerText.setText( `${manpower.adult}/${manpower.house}`);

        const data = resData.getRes( GameData.saveData.storageID);
        const inventory = getOwnedInventory(this.scene.get('metaMap')?.mapDatas, GameData.saveData.storageID);
        const count = {fresh:0, perm:0, house:0, labor:0, misc:0, weapon:0, ammo:0}
        // console.log(res[1])
   
        for(let i = 0 ; i<inventory.foods.length ;i++){
            const food = inventory.foods[i];
            count[food.fresh]+=food.num;
        }

        for(let i = 0 ; i<inventory.miscs.length ;i++){
            const item= inventory.miscs[i];
            count.misc +=item.num;
        }
        for(let i = 0 ; i<inventory.weapons.length ;i++){
            const item= inventory.weapons[i];
            count[item.type]+=item.num;
        }
        
 
        data.food = count.fresh+count.perm;
        data.misc = count.misc;

        ctn.manPowerText.setText(`${data.labor}/${data.maxLabor} 🏠${data.house}`);
        ctn.ammoText.setText(`${count.weapon}/${count.ammo}`);
        ctn.foodText.setText(`${count.fresh}/${count.perm}`);
        ctn.miscText.setText(`${data.misc}`);
        ctn.fuelText.setText(`${data.fuel}`);

        if(delta !=null){
            if(turnEnd){
                this.turn.day++;
                if(this.turn.day>365) {
                    this.turn.day =1;
                    this.turn.year++
                }
                //console.log(data)
                Object.keys(data).forEach((item) => {
                //console.log(`${item}:${res[1][item]}`)
                    /*
                    if(delta[item]!=0 && delta[item].length ==null){
                        //배열이 아닌 경우
                        if(ctn[item] !=null){
                           // data[item] += delta[item];
                            this.createFloatingText( ctn[item].x, ctn[item].y+30, '', `${(delta[item]>0 ? '+': '' )}${delta[item]}`); 
                        }
                    
                        if(item =='death'){
                            this.createFloatingText( ctn.manPower.x+40, ctn.manPower.y+30, '', 
                            `-${delta[item]}`);
                        }
                    }
                    if(delta.foods.length>0){
                        for(let n =0 ;n < delta.foods.length; n++){
                            const item = delta.foods[n];
                            //data.food += item.num;
                             this.createFloatingText( ctn.food.x, ctn.food.y+60+ n*30,
                                 ``,
                                 `${item.tag} ${(item.num>0 ? '+': '' )}${item.num}`); 
                        }
                    }
                    if(delta.miscs.length>0){
                        for(let n =0 ;n < delta.miscs.length; n++){
                            const item = delta.miscs[n];
                           // data.misc += item.num;
                             this.createFloatingText( ctn.misc.x+30, ctn.misc.y+60 + n*30,
                                 ``,
                                 `${item.tag} ${(item.num>0 ? '+': '' )}${item.num}`); 
                        }
                    }
                        */
                })
            }
            
        }
        ctn.turnText.setText( `Year ${this.turn.year}, day ${this.turn.day}`);
    }
    make_resourceBar(){
        this.resourceContainer = this.add.container(0, 0).setDepth(2);
        const fontStyle ={
            fontFamily:'Arial',
            fontSize: '24px',
            fill: CSS_COLORS.white,
            padding:{ x: 2, y: 2 }
        }
        const startX = this.scale.width- 820;
        const startY = 32;
        const menuBg = this.add.rectangle(0,0,this.scale.width,60,COLORS.modalSurface,0.9).setStrokeStyle(2,COLORS.white).setOrigin(0)
        .setInteractive(); // 뒤쪽 인게임 클릭 차단;

        const pauseBtn =  this.makeButton(50,30,80,50, 'MENU');
        pauseBtn.on('pointerdown', () => {
            // GameScene의 pauseGame 메서드 직접 호출 또는 이벤트 발송
            const gameScene = this.scene.get('GameScene');
            gameScene.pauseGame();
        });

        const turnTxt = this.add.text(210, startY, `Year ${this.turn.year}, week ${this.turn.week}`,fontStyle).setOrigin(0.5)

        const padding = 180;
        const manPower = this.makeResourceButton(startX,startY,160,50, '👤',` 0/0/10`);
        manPower.on('pointerdown', ()=>{
            openPopulationModal(this, { mode: 'view' });
        })
        

        const ammo = this.makeResourceButton(startX+padding*1, startY,160,50,'🔫', `0/1000`);
        ammo.on('pointerdown', ()=> openResourceModal(this, 'weapons'));
         
        const food = this.makeResourceButton(startX+padding*2,startY,160,50, '🥔',`0/1000`); 
        food.on('pointerdown', ()=> openResourceModal(this, 'foods'));

        const misc = this.makeResourceButton(startX+padding*3,startY,160,50, '⚙️', `0/1000`);
        misc.on('pointerdown', ()=> openResourceModal(this, 'miscs'));


        const fuel = this.makeResourceButton(startX+padding*4,startY,160,50, '⛽',`0/1000`); //


        this.resourceContainer.add([menuBg, pauseBtn, turnTxt, manPower, ammo , food, misc, fuel ])
        this.resourceContainer.manPowerText = manPower.nameTxt;
        this.resourceContainer.ammoText = ammo.nameTxt;
        this.resourceContainer.foodText = food.nameTxt;
        this.resourceContainer.miscText = misc.nameTxt;
        this.resourceContainer.fuelText = fuel.nameTxt;
        this.resourceContainer.manPower = manPower;
        this.resourceContainer.ammo = ammo;
        this.resourceContainer.food = food;
        this.resourceContainer.misc = misc;
        this.resourceContainer.fuel = fuel;

        this.resourceContainer.turnText = turnTxt;
        this.renderResourceBar();
    }
    makeResourceButton(x,y, width,height,  icon,text, options={}){
        const container = this.add.container(x,y).setInteractive({ 
            hitArea: new Phaser.Geom.Rectangle(-width/2, -height/2,width, height), 
            hitAreaCallback: Phaser.Geom.Rectangle.Contains,
            useHandCursor: true // 컨테이너에 직접 커서 설정
        });;
         const iconStyle ={
            fontFamily:'Arial',
            fontSize: '24px',
            fill: CSS_COLORS.white,
            padding:{ x: 2, y: 2 }
        }
          const fontStyle ={
            fontFamily:'Arial',
            fontSize: '24px',
            fill: CSS_COLORS.white,
            align:'right',
            padding:{ x: 2, y: 2 },
            fixedWidth:width
        }
        const color = options.color?? COLORS.modalSurface;
         const bg = this.add.rectangle(0,0,width,height, color ,1).setStrokeStyle(2,COLORS.white).setOrigin(0.5);
        const iconTxt = this.add.text(-width/2+10,0, icon, iconStyle).setOrigin(0,0.5);
        const nameTxt = this.add.text(width/2-10,0,text, fontStyle).setOrigin(1,0.5);


        container.add([bg, iconTxt, nameTxt]);
        container.bg = bg;
        container.nameTxt = nameTxt;
        container.icon = iconTxt;
        return container;
    }


    make_pauseManuContainer() {
        this.pauseMenuContainer = this.add.container(this.scale.width / 2, this.scale.height / 2);
        this.pauseMenuContainer.setVisible(false);
        this.pauseMenuContainer.setDepth(100);

        // 어두운 반투명 배경 레이어 (화면 전체 덮기)
        const overlay = this.add.rectangle(0, 0, this.scale.width, this.scale.height, COLORS.black, 0.7)
        .setInteractive({ useHandCursor: true });
        overlay.on('pointerdown', () => {
            // UIScene -> GameScene으로 재개 이벤트 발송
            this.registry.events.emit(GameEvents.GAME_PAUSE,false);
            
        }); 
//            .setInteractive(); // 뒤쪽 인게임 클릭 차단

        // 팝업 박스
        const menuBg = this.add.rectangle(0, 0, 320, 240, COLORS.darkerGray, 0.95)
            .setStrokeStyle(2, COLORS.white);

        const titleText = this.add.text(0, -80, LanguageData.getText('paused'), {
            fontSize: '28px',
            fill: CSS_COLORS.white
        }).setOrigin(0.5);

        // 계속하기 (Resume) 버튼
        const resumeBtn = this.add.text(0, -10, LanguageData.getText('resume'), {
            fontSize: '20px',
            fill: CSS_COLORS.progressGreen
        }).setOrigin(0.5).setInteractive({ useHandCursor: true });

        resumeBtn.on('pointerdown', () => {
            // UIScene -> GameScene으로 재개 이벤트 발송
            this.registry.events.emit(GameEvents.GAME_PAUSE,false);
        });

        // 메인 메뉴로 이동 버튼
        const mainBtn = this.makeButton(0,40,160,40,'main_menu');
        mainBtn.on('pointerdown', () => {
            // GameScene과 UIScene을 모두 멈추고 MainMenuScene으로 이동
            this.scene.stop('GameScene');
            this.scene.stop('UIScene');
            this.scene.stop('metaMap');
            
            this.scene.start('MainMenuScene');
        });
        const seedNameText = this.add.text(0, 90, `Seed: ${this.seedName}` , {
            fontSize: '16px',
            fill: CSS_COLORS.white
        }).setOrigin(0.5);
        // 컨테이너에 요소 추가
        this.pauseMenuContainer.add([overlay, menuBg, titleText, resumeBtn, mainBtn,seedNameText]);
    }

    createFloatingText(startX, startY, textureKey, message) {
        // 1. 이미지와 텍스트를 하나로 묶을 컨테이너 생성
        const container = this.add.container(startX, startY).setDepth(20);

        // 2. 이미지 생성 (컨테이너 내부 좌표 0, 0 기준)
        const img = this.add.image(-50, 0, textureKey);
        
        // 3. 텍스트 생성 (이미지 오른쪽에 배치하거나 알맞게 정렬)
        // 원하시는 정렬 방식에 따라 x, y 값을 조절하세요.
        const txt = this.add.text(-30, 0, message, {
            fontSize: '24px',
            color: CSS_COLORS.white,
            fontFamily: 'Arial Black',
            stroke: CSS_COLORS.black,
            strokeThickness: 3,
            fontWeight: 'bold'
        }).setOrigin(0, 0.5); // 세로 정렬 중심을 맞춤

        // 4. 컨테이너에 이미지와 텍스트 담기
        container.add([img, txt]);

        // 5. 2초 동안 위로 올라가며 서서히 사라지는 트윈(Tween) 효과 적용
        this.tweens.add({
            targets: container,
            y: startY - 50,       // 2초 동안 위로 50px 만큼 이동
            alpha: 1,             // 투명도를 0으로 만들어 서서히 사라지게 함
            duration: 2000,       // 2000ms = 2초
            ease: 'Linear',       // 일정한 속도로 이동
            onComplete: () => {
                container.destroy(); // 연출이 끝나면 메모리에서 완전히 삭제 (중요)
            }
        });
    }
    calculateData(){
        const metaMap = this.scene.get('metaMap');
        const res= calculateResourceData(metaMap);
        metaMap.ensureLocalGarrisons();
        this.renderResourceBar( res );
    }
    turnEnd(){
        this.registry.events.emit(GameEvents.TURN_END, true);
        
        this.calculateData();
        this.forceUpdateTileInfo();
        //this.renderSubTileInfo(null,false);
        this.createFloatingText( this.endTurnButton.x, this.endTurnButton.y, '','endTurn');
        for(let i = 0 ; i<this.subTileInfoContainerArray.length ; i++){
            if(this.subTileInfoContainerArray[i].func !=null) this.subTileInfoContainerArray[i].func();
            if(this.subTileInfoContainerArray[i].rawdata.state=='destroy') {
                this.subTileInfoContainerArray[i].destroy();
                this.subTileInfoContainerArray.splice(i,1);
                i--;
            }
            
        }

        if(this.subTileInfoContainer!=null){
            if(this.subTileInfoContainer.func!=null) this.subTileInfoContainer.func(); 
            if(this.subTileInfoContainer.rawdata?.state=='destroy') this.subTileInfoContainer.destroy();
        }
        if (this.populationModal?.active && this.populationModal.refresh) {
            this.populationModal.refresh();
        }
        if (this.resourceItemsModal?.active && this.resourceItemsModal.refresh) {
            this.resourceItemsModal.refresh();
        }
        
    }
    makeButton(x,y, width,height, text, options={}){
        const container = this.add.container(x,y).setInteractive({ 
            hitArea: new Phaser.Geom.Rectangle(-width/2, -height/2,width, height), 
            hitAreaCallback: Phaser.Geom.Rectangle.Contains,
            useHandCursor: true // 컨테이너에 직접 커서 설정
        });
         const fontStyle ={
            fontFamily:'Arial',
            fontSize: '16px',
            fill: CSS_COLORS.white,
            padding:{ x: 2, y: 2 }
        }
        const color = options.color?? COLORS.modalSurface;
         const bg = this.add.rectangle(0,0,width,height, color ,1).setStrokeStyle(2,COLORS.white).setOrigin(0.5);
         
        const nameTxt = this.add.text(0,0, LanguageData.getText(text), fontStyle).setOrigin(0.5);

        container.add([bg, nameTxt]);
        container.bg = bg;
        container.nameTxt = nameTxt;
        container.nameText = nameTxt;
        return container;
    }


}
