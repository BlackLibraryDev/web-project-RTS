import { GameData, getOwnedInventory, POP_RANKS } from "./core/data.js";
import { createFacilityData } from './core/facilities.js';
import { LanguageData } from "./core/translate.js";
import { COLORS, CSS_COLORS } from './core/theme.js';

const maxHunger = 5;
const maxThirst = 4;
const maxHappy = 10;
const populationBarWidth = 60;
const populationRankLabels = {
    [POP_RANKS.civilian]: '민간인',
    [POP_RANKS.slave]: '노예',
    [POP_RANKS.prisoner]: '포로'
};

export function renderSubModal(scene, data, isReadOnly =false){
    
    if(scene.subTileInfoContainer){
        scene.subTileInfoContainer.destroy();
        scene.subTileInfoContainer = null;
    }
     const container = scene.add.container(scene.scale.width/2, scene.scale.height/2).setDepth(10);
     container.id = data.id;
     container.rawdata = data;
    const fontStyle ={
        fontFamily:'Arial',
        fontSize: '24px',
        fill: CSS_COLORS.white,
        padding:{ x: 2, y: 2 }
    } 

    const startX = 340-scene.scale.width/2;
    const startY = 150-scene.scale.height/2;
    const menuBg = scene.add.rectangle(startX,startY,300,400,COLORS.modalSurface,0.7).setStrokeStyle(2,COLORS.white)
    .setInteractive().setOrigin(0); // 뒤쪽 인게임 클릭 차단;

    let isDragging = false;
    let dragOffsetX = 0;
    let dragOffsetY = 0;
    let isPinned =false;

    // 1. menuBg 클릭 시 드래그 시작
    menuBg.on('pointerdown', (pointer) => {
        if (pointer.button !== 0) return;
         for(let i = 0 ; i< scene.subTileInfoContainerArray.length ; i++){
            scene.subTileInfoContainerArray[i].setDepth(9)
         }
         container.setDepth(10)
         //console.log(scene.subTileInfoContainer)
        isDragging = true;
        dragOffsetX = pointer.x - container.x;
        dragOffsetY = pointer.y - container.y;
    });

    // 2. 드래그 이동 및 해제
    const onPointerMove = (pointer) => {
        if (!isDragging) return;
        container.x = pointer.x - dragOffsetX;
        container.y = pointer.y - dragOffsetY;
    };

    const onPointerUp = () => {
        isDragging = false;
    };

    // 3. 바깥 클릭 감지 (전역 pointerdown)
    const onOutsidePointerDown = (pointer, currentlyOver) => {
        if (container.populationModalOpen) return;
        // 클릭된 위치에 있는 오브젝트들 중 container의 자식(menuBg, 내부 버튼 등)이 하나라도 있는지 확인
        const isClickedInside = currentlyOver.some(obj => container.list.includes(obj));
        // 컨테이너 내부를 클릭한 게 아니라면 창 닫기(destroy)
        if (!isClickedInside && isPinned==false) {
            container.destroy();
        }
    };

    scene.input.on('pointermove', onPointerMove);
    scene.input.on('pointerup', onPointerUp);

    // ⚠️ 중요: 이 메뉴를 여는 클릭 이벤트와 겹쳐서 생성되자마자 바로 닫히는 현상 방지
    scene.time.delayedCall(0, () => {
        if (container && container.active) {
            scene.input.on('pointerdown', onOutsidePointerDown);
        }
    });

    // 4. 컨테이너가 파괴될 때 등록했던 모든 전역 이벤트 리스너 깔끔하게 제거
    container.once('destroy', () => {
        if(scene.subTileInfoContainer ==container) scene.subTileInfoContainer = null;
         for(let i = 0 ; i< scene.subTileInfoContainerArray.length ; i++){
            if(scene.subTileInfoContainerArray[i].id == container.id) {
                scene.subTileInfoContainerArray.splice(i,1);
                break;
            }
        }
        scene.input.off('pointermove', onPointerMove);
        scene.input.off('pointerup', onPointerUp);
        scene.input.off('pointerdown', onOutsidePointerDown);
    });
    

    // 어두운 반투명 배경 레이어 (화면 전체 덮기)
    /*
    const overlay = scene.add.rectangle(320, 0, scene.scale.width, scene.scale.height, COLORS.black, 0)
    .setInteractive({ useHandCursor: true });
    overlay.on('pointerdown', () => {
        //container.destroy();
        //scene.subTileInfoContainer = null;
    }); 
    */
    const titleTxt = scene.add.text(startX+10,startY+10, LanguageData.getText(data.tag) ,fontStyle).setOrigin(0);
    const infoTxt = scene.add.text(startX+10, startY+ 160, '', fontStyle).setOrigin(0).setFontSize(20);
    const resourceTxt = scene.add.text(startX+10,startY+50, data.resource ,fontStyle).setOrigin(0).setFontSize(16);
    const bar = scene.add.graphics();

    const pin = scene.add.text(startX + 295, startY+10, '📌',fontStyle ).setOrigin(1,0).setInteractive({ useHandCursor: true });;
    pin.on('pointerdown', () => {
        if(isPinned){
            //고정해제
            for(let i = 0 ; i< scene.subTileInfoContainerArray.length ; i++){
                if(scene.subTileInfoContainerArray[i] == container) {
                    scene.subTileInfoContainerArray.splice(i,1);
                    break;
                }
            }
            scene.subTileInfoContainer = container;
            pin.setText('📌');
        }else{
            //고정
            scene.subTileInfoContainer = null
            for(let i = 0 ; i< scene.subTileInfoContainerArray.length ; i++){
                if(scene.subTileInfoContainerArray[i].id == container.id) {
                    scene.subTileInfoContainerArray[i].destroy();
                    scene.subTileInfoContainerArray.splice(i,1);
                    break;
                }
            }
            scene.subTileInfoContainerArray.push( container );
            pin.setText('📍');
        }
        isPinned = !isPinned;
    }); 
    
    container.add( [  menuBg, titleTxt, resourceTxt, infoTxt, bar, pin]); //overlay,
    
    container.items={
        titleText:titleTxt,
        infoText:infoTxt,
        resourceText:resourceTxt,
        bar:bar,
        startX:startX,
        startY:startY,
        pin:pin

    }
    if(data.state =='active'){
        switch(data.type){
            case 'house':
                 renderSubModal_house(scene, container, data, isReadOnly);
                //renderSubModalBar(scene, container,data);
                break;
            
            case 'facility':
                renderSubModal_facility(scene, container,data);
                break;

            case 'farm':
                renderSubModal_facility(scene, container,data);
                break;
        }
    }
    
    if(data.add!=null){
        renderSubModal_add(scene,container, data);
    }
    if(data.isWorkable ){
        renderSubModal_workable(scene, container, data, isReadOnly);
        renderSubModalBar(scene, container,data);
    }
    

    scene.subTileInfoContainer = container;
    return container;
}

function renderSubModal_facility(scene, container, data){
    //시설 관리
     const fontStyle ={
        fontFamily:'Arial',
        fontSize: '24px',
        fill: CSS_COLORS.white,
        padding:{ x: 2, y: 2 }
    } 

    const items = container.items;
    const btMake = scene.makeButton(items.startX+150, items.startY+320, 260,80, ('schedule'),{color:COLORS.primaryBlue});
    let bar = scene.add.graphics();

     const func = ()=>{
        //console.log(data.work)
        const txt = data.work!=null? data.work.tag :  'schedule';
        const color = data.work!=null? COLORS.modalSurface : COLORS.primaryBlue;
        btMake.nameText.setText( LanguageData.getText( txt ));
        btMake.bg.setFillStyle( color );
        if(data.work){
            bar.clear();
            bar = renderPercentageBar(scene, data.work, items.startX+20, items.startY+350, 260, 10).bar;
            container.add(bar);
        }else{
            bar.clear();
        }
        
    }


    btMake.on('pointerdown', ()=>{
        const container2 =scene.add.container(0,0).setDepth(100);
        const width =300;
        const height = 500;

        const overlay = scene.add.rectangle(scene.scale.width/2, scene.scale.height/2, scene.scale.width, scene.scale.height, COLORS.black, 0.5)
        .setInteractive({ useHandCursor: true });
        overlay.on('pointerdown', () => {
            container2.destroy();
        }); 
        const menuBg = scene.add.rectangle(scene.scale.width/2-width/2,scene.scale.height/2-height/2,width,height,COLORS.modalSurface,0.7).setStrokeStyle(2,COLORS.white)
         .setOrigin(0); // 뒤쪽 인게임 클릭 차단;

        container2.add([overlay, menuBg]);

         const array =  data.workList ?? [];
        for(let i =0 ; i< array.length ; i++){
            const work = array[i];
            const workContainer = scene.add.container(0,0).setDepth(11);
            const bg = scene.add.rectangle(menuBg.x+10, menuBg.y+10 , 280, 70,COLORS.modalSurface,0.8).setStrokeStyle(2,COLORS.white)
             .setInteractive({ useHandCursor: true }).setOrigin(0); 
            bg.on('pointerdown', ()=>{
                if(data.work.tag != work.tag){
                    data.work = {... work};
                }
                
                func();
                container2.destroy();
            })
            const titleTxt = scene.add.text(menuBg.x+15, menuBg.y+15, `${LanguageData.getText(work.tag)} (+${work.min}~${work.max})` ,fontStyle);
            const infoTxt =  scene.add.text(menuBg.x+15, menuBg.y+45, `days:${work.maxAmount}, repeat: ${work.repeat<0? 'infinity': work.repeat }` ,fontStyle).setFontSize(16);
           
            
            workContainer.add([bg,titleTxt,infoTxt]);

            workContainer.y = i*80+10;
            container2.add(workContainer);
        }

        
    })
    const originFunc1 = container.func; // 무한 루프 방지를 위해 원본 저장
    container.func = (...args) =>{
        if(originFunc1) originFunc1(...args);
        func(...args);
    }
    
    container.add([btMake]);
    func();
}



function renderSubModal_workable(scene, container, data, isReadOnly=false){
    
    const items = container.items;
    
    const btDel = scene.makeButton(items.startX+150, items.startY+360, 240,50, LanguageData.getText('demolition'));
    const btUp = scene.makeButton(items.startX+270,items.startY +110, 40,40, '+');
    const btDown = scene.makeButton(items.startX +30,items.startY +110, 40,40, '-');
    const laborText = scene.add.text(items.startX+150, items.startY +110 , ``, {
        fontFamily:'Arial',
        fontSize: '24px',
        fill: CSS_COLORS.white,
        align:'center',
        padding:{ x: 2, y: 2 }
    } ).setOrigin(0.5);
    container.add([btUp,btDown,laborText])

   // Calculate(scene,items, data);
   const calculate = ()=>{
        scene.calculateData();
        //res[team][fs.resource] += delta *fs.labor;
        if(data.state =='building'){
            items.infoText.setText(`state: ${data.state}`);
        }else{
            //건설완료
            if(data.type=='house'){
                
                renderSubModal(scene,data);
                container.destroy();
                return;
            }
            
            //건설완료 조건문 끝
            
            items.infoText.setText(`Max Labor : ${data.maxLaborBackup}\nEstimate income: \n   (Rad debuff: -${ Math.ceil(data.radDebuf*1000)/10}%)\n`);
            if(data.output!=null ){
                const xp = isReadOnly? 1 : ( data.amount>0 ? (data.labor>0 ? data.labor : 1) : 0 ) * (data.radDebuf ?? 1);
                for(let i =0 ; i<data.output.length;i++){
                    const item = data.output[i];
                    const per = item.percentage<1 ? `(${Math.floor( item.percentage*100)}%)` : '';
                    if(item.min < item.max){
                        items.infoText.text += `+ ${item.tag}: +${Math.ceil(item.min *xp)}~${Math.ceil(item.max*xp)} ${per}\n`;
                    }else{
                        items.infoText.text += `+ ${item.tag}: +${Math.ceil(item.max)} (rarely)\n`;
                    }
                    
                }
            }
            
        }
        
        laborText.setText( `${LanguageData.getText('labor')}: ${data.labor}/${data.maxLabor}`);
        
    }

    const originFunc1 = container.func; // 무한 루프 방지를 위해 원본 저장
    container.func = (...args) =>{
        if(originFunc1) originFunc1(...args);
        renderSubModalBar(scene, container,data);
        calculate(...args);
    } 
    container.func();
    btUp.on('pointerdown', () => {
        const player = GameData.saveData;
        if(data.isWorkable){
            if(data.maxLabor < data.maxLaborBackup){
                //player.manPower--;
                data.maxLabor++
                container.func();
                scene.forceUpdateTileInfo();
                scene.renderResourceBar();

                const cont = findSameIDcontainer(scene, container.id)?.func();;
            }
        }
    });
    btDown.on('pointerdown', () => {
        const player = GameData.saveData;
        if(data.isWorkable){
            if(data.maxLabor>0){
                //player.manPower++;
                data.maxLabor--
                container.func();
                scene.forceUpdateTileInfo();
                scene.renderResourceBar();

                const cont = findSameIDcontainer(scene, container.id)?.func();
                
            }
        }
    });
    if(isReadOnly){
        btDown.setVisible(false);
        btUp.setVisible(false);
        laborText.setVisible(false);
    }
}

function renderSubModal_add(scene, container, data){
    const items = container.items;
    items.pin.setVisible(false);

    if(items.list!=null){
        for( let i =0 ;i <items.list.length ; i++){
            items.list[i].destroy();
        }
        items.list = [];
    }
    
    //건설항목 등 무언가 추가하는 경우
    items.list = [];
    if(items.addTabs){
        items.addTabs.forEach((button) => button.destroy());
    }
    items.addTabs = [];
    const addList = [];
    switch(scene.tileData.tag){
        case 'water':
            addList.push( 
                createFacilityData('fishBay',{state:'building'}), 
                createFacilityData('waterPump',{state:'building'})
            );
            break;

        default:
            addList.push(
                createFacilityData('baseCamp', {amount:0, pop:[]}),
                createFacilityData('mouseFarm',{state:'building'}),
                createFacilityData('yard',{state:'building'}), 
                createFacilityData('radCleaner',{state:'building'}),
                createFacilityData('bucher',{state:'building'})
            );
        break
    }

    const categories = ['all', ...new Set(addList.map((facility) => facility.type).filter(Boolean))];
    let activeCategory = 'all';
    const drawFacilityList = () => {
        items.list.forEach((item) => item.destroy());
        items.list = [];
        const filteredList = activeCategory === 'all'
            ? addList
            : addList.filter((facility) => facility.type === activeCategory);

        filteredList.forEach((facility, index) => {
            const ct = scene.make_tileInfoContainer(1, facility, items.startX+15, items.startY +65 + index*60);
            ct.nameText.setText(`+add ${LanguageData.getText(ct.itemData.tag)} `);
            const spent = ct.itemData.cost;
            let txt = '';
            if(spent!=null){
                Object.keys(spent).forEach((item) => {
                    txt += `${item}: ${Math.abs(spent[item])}`;
                });
            }
            ct.infoText.setText(txt);
            ct.off('pointerDown');
            ct.on('pointerdown', () => {
                const cost = ct.itemData.cost;
                scene.tileData.facility.push(ct.itemData);
                scene.calculateData();
                scene.forceUpdateTileInfo();
                scene.renderResourceBar([null, cost]);
                scene.renderSubTileInfo(null,false);
            });
            items.list.push(ct);
            container.add(ct);
        });
    };

    const tabGap = 4;
    const tabWidth = (270 - tabGap * (categories.length - 1)) / categories.length;
    categories.forEach((category, index) => {
        const label = category === 'all' ? '전체' : LanguageData.getText(category);
        const button = scene.makeButton(
            items.startX + 15 + index * (tabWidth + tabGap) + tabWidth / 2,
            items.startY + 35,
            tabWidth,
            30,
            label,
            { color: category === activeCategory ? COLORS.primaryBlue : COLORS.card }
        );
        button.nameTxt.setFontSize(`${Math.min(14, Math.max(9, tabWidth * 0.22))}px`);
        button.on('pointerdown', () => {
            activeCategory = category;
            items.addTabs.forEach((tab, tabIndex) => {
                tab.bg.setFillStyle(categories[tabIndex] === activeCategory ? COLORS.primaryBlue : COLORS.card);
            });
            drawFacilityList();
        });
        items.addTabs.push(button);
        container.add(button);
    });
    drawFacilityList();
    return container;
}

function renderSubModal_house(scene, container, data, isReadOnly=false){
    const items = container.items;
    items.infoText.y = items.startY+100;
    items.resourceText.setVisible(true);
    const fontStyle ={
        fontFamily:'Arial',
        fontSize: '18px',
        fill: CSS_COLORS.white,
        padding:{ x: 2, y: 2 }
    } 

    let slots = [];
    const movePopButton = scene.makeButton(
        items.startX + 150,
        items.startY + 330,
        240,
        46,
        '인구 이동',
        { color: COLORS.primaryBlue }
    );
    movePopButton.on('pointerdown', () => {
        const tile = scene.tileData;
        if (!tile || tile.team !== 1 || data.pop.length >= data.maxAmount) return;
        openPopulationModal(scene, { mode: 'transfer', houseContainer: container, targetTile: tile, house: data });
    });
    container.add(movePopButton);

    const personSlots = (x,y, person={}) =>{
        const ct = scene.add.container(items.startX+300+x, items.startY +210+y );
        const nameTxt = scene.add.text(0,0, `${person.tag} ${person.age? '('+person.age+')': ''}` , fontStyle).setOrigin(0);

        const happyTxt = scene.add.text(150,0, person.happy, fontStyle).setOrigin(0);

        const hungerTxt = scene.add.text(200,0, person.hunger, fontStyle).setOrigin(0);

        const thirstTxt = scene.add.text(250,0, person.thirst, fontStyle).setOrigin(0);

        ct.add([nameTxt,happyTxt, hungerTxt, thirstTxt]);
        container.add(ct);
        slots.push(ct);
    }   

    const calculate = ()=>{
        if(data.state =='building'){
            items.infoText.setText(`state: ${data.state}`);
        }else{
            items.titleText.setText( `${LanguageData.getText(data.tag)} (${data.pop.length}/${data.maxAmount})`)
            items.resourceText.setText( `house upkeep: +${data.amount}`);
            movePopButton.setVisible(
                !isReadOnly && scene.tileData?.team === 1 && data.pop.length < data.maxAmount
            );
            movePopButton.nameText.setText(`인구 이동 (${data.pop.length}/${data.maxAmount})`);

            items.infoText.setText(`${LanguageData.getText('houseMember')}: ${data.pop.length}\n`);

            for(let n =0; n < slots.length; n++){
                slots[n].destroy();
            }
            slots = [];
            if(data.pop.length>0){
                personSlots(-287, -83, {tag:'Name', happy:'♥️', hunger:'🥩', thirst:'💧' });
                for(let n =0 ;n< data.pop.length; n++){
                    if(isReadOnly){
                        personSlots(-280, -60+ n*20, {tag:'???', happy:'', hunger:'', thirst:'' } );
                    }else{
                        const person = data.pop[n];
                        personSlots(-280, -60+ n*20, person);
                    }
                }
            }
            
        }
    }
    

    container.func =()=>{
        renderSubModalBar(scene, container,data);
        calculate();
    } 
    container.func();

    return container;
}

export function openPopulationModal(scene, options = {}){
    const mode = options.mode ?? 'view';
    const isTransfer = mode === 'transfer';
    const houseContainer = options.houseContainer ?? null;
    const targetTile = options.targetTile ?? null;
    const house = options.house ?? null;
    const metaMap = scene.scene.get('metaMap');
    const getPeople = () => {
        const currentPeople = [];
        for (const row of metaMap.mapDatas) {
            for (const sourceTile of row) {
                if (sourceTile.team !== 1 || (isTransfer && sourceTile === targetTile)) continue;
                for (const person of sourceTile.pop ?? []) {
                    if (!isTransfer || person.house === '' || person.house == null) {
                        currentPeople.push({ person, sourceTile });
                    }
                }
            }
        }
        return currentPeople;
    };
    let people = getPeople();

    if (houseContainer) houseContainer.populationModalOpen = true;
    const modal = scene.add.container(scene.scale.width / 2, scene.scale.height / 2).setDepth(30);
    if (houseContainer) houseContainer.populationModal = modal;
    scene.populationModal = modal;

    const resetParentModalState = () => {
        if (!houseContainer) return;
        houseContainer.populationModalOpen = false;
        houseContainer.populationModal = null;
    };
    const close = () => {
        if (!modal.active) return;
        modal.destroy();
    };
    modal.once('destroy', () => {
        if (scene.populationModal === modal) scene.populationModal = null;
        scene.time.delayedCall(0, resetParentModalState);
    });
    if (houseContainer) {
        houseContainer.once('destroy', () => {
            if (modal.active) modal.destroy();
        });
    }

    const overlay = scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, COLORS.black, 0.55)
        .setInteractive();
    overlay.on('pointerdown', close);
    const background = scene.add.rectangle(0, 0, 800, 600, COLORS.modalSurface, 0.98)
        .setStrokeStyle(2, COLORS.white)
        .setInteractive();
    const title = scene.add.text(-370, -278, '', {
        fontFamily: 'Arial', fontSize: '24px', fill: CSS_COLORS.white
    }).setOrigin(0, 0);
    const headerStyle = { fontFamily: 'Arial', fontSize: '14px', fontStyle: 'bold', fill: CSS_COLORS.headerBlue };
    const columnHeaders = [
        scene.add.text(-345, -220, 'Name(tag)', headerStyle),
        scene.add.text(-240, -220, 'age', headerStyle),
        scene.add.text(-195, -220, 'Lv', headerStyle),
        scene.add.text(-150, -220, 'XP', headerStyle),
        scene.add.text(-75, -220, 'hunger', headerStyle),
        scene.add.text(-5, -220, 'Thirst', headerStyle),
        scene.add.text(65, -220, 'Happy', headerStyle),
        scene.add.text(140, -220, 'House', headerStyle),
        scene.add.text(205, -220, '계급', headerStyle)
    ];
    columnHeaders.forEach((header) => header.setOrigin(0, 0));
    const listContainer = scene.add.container(0, 0);
    const pageText = scene.add.text(0, 260, '', {
        fontFamily: 'Arial', fontSize: '18px', fill: CSS_COLORS.white
    }).setOrigin(0.5);
    const confirmButton = scene.makeButton(285, 260, 150, 42, '인구 이동', { color: COLORS.primaryBlue });
    const scrollBar = scene.add.graphics();
    modal.add([overlay, background, title, ...columnHeaders, listContainer, scrollBar, pageText, confirmButton]);

    const viewportHeight = 410;
    const viewportWidth = 740;
    const maskGraphics = scene.make.graphics({
        x: scene.scale.width / 2 - viewportWidth / 2,
        y: scene.scale.height / 2 - 195,
        add: false
    });
    maskGraphics.fillStyle(COLORS.white).fillRect(0, 0, viewportWidth, viewportHeight);
    const listMask = maskGraphics.createGeometryMask();
    listContainer.setMask(listMask);
    modal.once('destroy', () => {
        listMask.destroy();
        maskGraphics.destroy();
    });

    const selected = new Set();
    const rowHeight = 62;
    let scrollY = 0;
    let pressedEntry = null;
    let gesturePointerId = null;
    let lastPointerY = 0;
    let dragDistance = 0;
    const availableBeds = () => Math.max(0, Number(house?.maxAmount || 0) - (house?.pop?.length ?? 0));
    const updateFooter = () => {
        if (isTransfer) {
            title.setText(`인구 이동 · 무주택 인력 선택 (빈자리 ${availableBeds()}명)`);
            pageText.setText(people.length === 0
                ? '이동 가능한 무주택 인력이 없습니다.'
                : `전체 ${people.length}명    선택 ${selected.size} / ${availableBeds()}`);
            confirmButton.setVisible(true);
            confirmButton.nameTxt.setText(`이동 (${selected.size})`);
        } else {
            title.setText(`전체 인구 · ${people.length}명`);
            pageText.setText(people.length === 0
                ? '표시할 인구가 없습니다.'
                : `전체 인구: ${people.length}명 · 휠로 목록 스크롤`);
            confirmButton.setVisible(false);
        }
    };

    const updateScrollBar = () => {
        const contentHeight = people.length * rowHeight;
        const maxScroll = Math.max(0, contentHeight - viewportHeight);
        scrollY = Phaser.Math.Clamp(scrollY, 0, maxScroll);
        listContainer.y = -scrollY;
        scrollBar.clear();
        if (maxScroll > 0) {
            scrollBar.fillStyle(COLORS.progressTrack, 1).fillRect(375, -195, 6, viewportHeight);
            const thumbHeight = Math.max(36, viewportHeight * viewportHeight / contentHeight);
            const thumbY = -195 + (scrollY / maxScroll) * (viewportHeight - thumbHeight);
            scrollBar.fillStyle(COLORS.primaryBlue, 1).fillRect(375, thumbY, 6, thumbHeight);
        }
    };

    const renderList = () => {
        listContainer.removeAll(true);
        for (let i = 0; i < people.length; i++) {
            const entry = people[i];
            const { person, sourceTile } = entry;
            const y = -168 + i * rowHeight;
            const card = scene.add.container(0, y);
            const box = scene.add.rectangle(
                0, 0, 720, 54,
                selected.has(entry) ? COLORS.selectedCard : COLORS.card,
                0.95
            )
                .setStrokeStyle(1, COLORS.white)
                .setInteractive({ useHandCursor: isTransfer });
            const columnStyle = { fontFamily: 'Arial', fontSize: '16px', fill: CSS_COLORS.white };
            const makeStatBar = (value, maxValue, fillColor = null) => {
                const bar = scene.add.graphics();
                const ratio = maxValue > 0 ? Phaser.Math.Clamp((Number(value) || 0) / maxValue, 0, 1) : 0;
                const color = fillColor ?? (ratio <= 0.25 ? COLORS.progressRed : ratio <= 0.5 ? COLORS.progressYellow : COLORS.progressGreen);
                bar.fillStyle(COLORS.progressTrack, 1).fillRect(0, -5, populationBarWidth, 10);
                bar.fillStyle(color, 1).fillRect(0, -5, Math.max(1, populationBarWidth * ratio), 10);
                return bar;
            };
            const nameText = scene.add.text(-345, -11, person.tag, columnStyle).setOrigin(0, 0);
            const ageText = scene.add.text(-240, -11, `${person.age ?? ''}`, columnStyle).setOrigin(0, 0);
            const levelText = scene.add.text(-195, -11, `${person.level ?? 1}`, columnStyle).setOrigin(0, 0);
            const xpBar = scene.add.container(-150, 0).add(makeStatBar(person.xp ?? 0, person.maxXp ?? 100, COLORS.primaryBlue));
            const hungerBar = scene.add.container(-75, 0).add(makeStatBar(person.hunger, maxHunger));
            const thirstBar = scene.add.container(-5, 0).add(makeStatBar(person.thirst, maxThirst));
            const happyBar = scene.add.container(65, 0).add(makeStatBar(person.happy, maxHappy));
            const hasHouse = person.house !== '' && person.house != null;
            const houseIcon = scene.add.text(140, -13, hasHouse ? '🏠' : '⛺', {
                fontFamily: 'Arial', fontSize: '20px', fill: CSS_COLORS.white
            }).setOrigin(0, 0);
            const rankText = scene.add.text(205, -11, populationRankLabels[person.rank] ?? '민간인', columnStyle).setOrigin(0, 0);
            const check = scene.add.text(345, -15, selected.has(entry) ? '✓' : '', {
                fontFamily: 'Arial', fontSize: '28px', fill: CSS_COLORS.selectionYellow
            }).setOrigin(0.5);

            if (isTransfer) {
                box.setStrokeStyle(2, selected.has(entry) ? COLORS.selectionYellow : COLORS.white);
                box.on('pointerdown', () => { pressedEntry = entry; });
            }
            card.add([box, nameText, ageText, levelText, xpBar, hungerBar, thirstBar, happyBar, houseIcon, rankText, check]);
            listContainer.add(card);
        }
        updateFooter();
        updateScrollBar();
    };

    modal.refresh = () => {
        const selectedPeople = new Set([...selected].map((entry) => entry.person));
        people = getPeople();
        selected.clear();
        for (const entry of people) {
            if (selectedPeople.has(entry.person)) selected.add(entry);
        }
        renderList();
    };

    confirmButton.on('pointerdown', () => {
        if (!isTransfer || selected.size === 0) return;
        let moved = 0;
        for (const { person, sourceTile } of selected) {
            if (house.pop.length >= house.maxAmount) break;
            const sourceIndex = sourceTile.pop.indexOf(person);
            if (sourceIndex < 0) continue;

            sourceTile.pop.splice(sourceIndex, 1);
            for (const sourceFacility of sourceTile.facility) {
                if (Array.isArray(sourceFacility.pop)) {
                    sourceFacility.pop = sourceFacility.pop.filter((resident) => resident !== person);
                }
            }
            person.house = house.id;
            person.work = '';
            house.pop.push(person);
            house.amount = house.pop.length;
            targetTile.pop.push(person);
            moved++;
        }
        if (moved === 0) return;

        scene.calculateData();
        scene.forceUpdateTileInfo();
        scene.renderResourceBar();
        if (houseContainer?.active && houseContainer.func) houseContainer.func();
        close();
    });

    const onWheel = (pointer, currentlyOver, deltaX, deltaY) => {
        if (!modal.active) return;
        const insideViewport = pointer.x >= scene.scale.width / 2 - viewportWidth / 2
            && pointer.x <= scene.scale.width / 2 + viewportWidth / 2
            && pointer.y >= scene.scale.height / 2 - 195
            && pointer.y <= scene.scale.height / 2 + 215;
        if (!insideViewport) return;
        scrollY += deltaY;
        updateScrollBar();
    };
    scene.input.on('wheel', onWheel);
    modal.once('destroy', () => scene.input.off('wheel', onWheel));

    const insideViewport = (pointer) =>
        pointer.x >= scene.scale.width / 2 - viewportWidth / 2
        && pointer.x <= scene.scale.width / 2 + viewportWidth / 2
        && pointer.y >= scene.scale.height / 2 - 195
        && pointer.y <= scene.scale.height / 2 + 215;
    const onPointerDown = (pointer) => {
        if (!modal.active || !insideViewport(pointer)) return;
        gesturePointerId = pointer.id;
        lastPointerY = pointer.y;
        dragDistance = 0;
    };
    const onPointerMove = (pointer) => {
        if (gesturePointerId !== pointer.id || !pointer.isDown) return;
        const deltaY = pointer.y - lastPointerY;
        dragDistance += Math.abs(deltaY);
        lastPointerY = pointer.y;
        if (dragDistance > 4) {
            scrollY -= deltaY;
            updateScrollBar();
        }
    };
    const onPointerUp = (pointer) => {
        if (gesturePointerId !== pointer.id) return;
        if (dragDistance <= 4 && isTransfer && pressedEntry) {
            if (selected.has(pressedEntry)) {
                selected.delete(pressedEntry);
            } else if (selected.size < availableBeds()) {
                selected.add(pressedEntry);
            }
            renderList();
        }
        gesturePointerId = null;
        pressedEntry = null;
        dragDistance = 0;
    };
    scene.input.on('pointerdown', onPointerDown);
    scene.input.on('pointermove', onPointerMove);
    scene.input.on('pointerup', onPointerUp);
    modal.once('destroy', () => {
        scene.input.off('pointerdown', onPointerDown);
        scene.input.off('pointermove', onPointerMove);
        scene.input.off('pointerup', onPointerUp);
    });
    renderList();
}

export function openResourceModal(scene, initialTab = 'miscs'){
    const getInventory = () => getOwnedInventory(
        scene.scene.get('metaMap')?.mapDatas,
        GameData.saveData.storageID
    );
    let inventory = getInventory();
    const tabs = ['all', 'weapons', 'foods', 'miscs'];
    let currentTab = tabs.includes(initialTab) ? initialTab : 'miscs';
    const getTabItems = () => {
        if (currentTab === 'all') {
            return [...(inventory?.weapons ?? []), ...(inventory?.foods ?? []), ...(inventory?.miscs ?? [])];
        }
        return inventory?.[currentTab] ?? [];
    };
    let items = getTabItems();
    const modal = scene.add.container(scene.scale.width / 2, scene.scale.height / 2).setDepth(30);
    scene.resourceItemsModal = modal;
    const overlay = scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, COLORS.black, 0.55).setInteractive();
    const background = scene.add.rectangle(0, 0, 800, 600, COLORS.modalSurface, 0.98)
        .setStrokeStyle(2, COLORS.white)
        .setInteractive();
    const title = scene.add.text(-370, -278, '', {
        fontFamily: 'Arial', fontSize: '24px', fill: CSS_COLORS.white
    }).setOrigin(0, 0);
    const tabButtons = tabs.map((tab, index) => {
        const label = tab[0].toUpperCase() + tab.slice(1);
        const button = scene.makeButton(-300 + index * 200, -230, 130, 36, label);
        button.nameTxt.setText(label);
        button.on('pointerdown', () => {
            currentTab = tab;
            items = getTabItems();
            scrollY = 0;
            renderItems();
        });
        return button;
    });
    const grid = scene.add.container(0, 0);
    const emptyText = scene.add.text(0, 0, '보유한 아이템이 없습니다.', {
        fontFamily: 'Arial', fontSize: '20px', fill: CSS_COLORS.white
    }).setOrigin(0.5);
    const scrollBar = scene.add.graphics();
    modal.add([overlay, background, title, ...tabButtons, grid, emptyText, scrollBar]);

    const viewportHeight = 410;
    const viewportWidth = 740;
    const maskGraphics = scene.make.graphics({
        x: scene.scale.width / 2 - viewportWidth / 2,
        y: scene.scale.height / 2 - 195,
        add: false
    });
    maskGraphics.fillStyle(COLORS.white).fillRect(0, 0, viewportWidth, viewportHeight);
    const mask = maskGraphics.createGeometryMask();
    grid.setMask(mask);
    const close = () => modal.destroy();
    overlay.on('pointerdown', close);
    modal.once('destroy', () => {
        if (scene.resourceItemsModal === modal) scene.resourceItemsModal = null;
        mask.destroy();
        maskGraphics.destroy();
    });

    const columns = 6;
    const cellSize = 104;
    const cellStep = 116;
    let contentHeight = 0;
    let scrollY = 0;
    const updateScroll = () => {
        const maxScroll = Math.max(0, contentHeight - viewportHeight);
        scrollY = Phaser.Math.Clamp(scrollY, 0, maxScroll);
        grid.y = -scrollY;
        scrollBar.clear();
        if (maxScroll > 0) {
            scrollBar.fillStyle(COLORS.progressTrack, 1).fillRect(375, -195, 6, viewportHeight);
            const thumbHeight = Math.max(36, viewportHeight * viewportHeight / contentHeight);
            const thumbY = -195 + (scrollY / maxScroll) * (viewportHeight - thumbHeight);
            scrollBar.fillStyle(COLORS.primaryBlue, 1).fillRect(375, thumbY, 6, thumbHeight);
        }
    };
    const fallbackIcons = {
        misc: '⚙️', scrapIron: '🔩',
        akm: '🔫', scar: '🔫', m1911: '🔫', ammo762: '📦', ammo556: '📦'
    };
    const renderItems = () => {
        grid.removeAll(true);
        contentHeight = Math.ceil(items.length / columns) * cellStep;
        title.setText(`${currentTab[0].toUpperCase() + currentTab.slice(1)} (${items.length})`);
        emptyText.setVisible(items.length === 0);
        tabButtons.forEach((button, index) => {
            button.bg.setFillStyle(tabs[index] === currentTab ? COLORS.primaryBlue : COLORS.card);
        });
        items.forEach((item, index) => {
            const column = index % columns;
            const row = Math.floor(index / columns);
            const cell = scene.add.container(-290 + column * cellStep, -143 + row * cellStep);
            const box = scene.add.rectangle(0, 0, cellSize, cellSize, COLORS.card, 0.95).setStrokeStyle(1, COLORS.white);
            const cellChildren = [box];
            if (item.type === 'foods') {
                const fresh = Number(item.freshDay);
                const maxFresh = Number(item.maxFresh ?? GameData.items[item.tag]?.freshDay);
                if (Number.isFinite(fresh) && Number.isFinite(maxFresh) && maxFresh > 0) {
                    const ratio = Phaser.Math.Clamp(fresh / maxFresh, 0, 1);
                    const barX = -50;
                    const barTop = -50;
                    const barWidth = 100;
                    const barHeight = 100;
                    const fillHeight = barHeight * ratio;
                    const freshColor = ratio <= 0.25
                        ? COLORS.progressRed
                        : ratio <= 0.5
                            ? COLORS.progressYellow
                            : COLORS.progressGreen;
                    const freshnessBar = scene.add.graphics();
                    freshnessBar.fillStyle(COLORS.progressTrack, 0.25).fillRect(barX, barTop, barWidth, barHeight);
                    if (fillHeight > 0) {
                        freshnessBar.fillStyle(freshColor, 0.35).fillRect(
                            barX,
                            barTop + barHeight - fillHeight,
                            barWidth,
                            fillHeight
                        );
                    }
                    cellChildren.push(freshnessBar);
                }
            }
            const icon = scene.add.text(0, -13, item.icon || fallbackIcons[item.tag] || '📦', {
                fontFamily: 'Arial', fontSize: '38px', fill: CSS_COLORS.white
            }).setOrigin(0.5);
            const name = scene.add.text(0, 0, LanguageData.getText(item.tag), {
                fontFamily: 'Arial', fontSize: '18px', fill: CSS_COLORS.white,
                align: 'center', wordWrap: { width: 94, useAdvancedWrap: true }
            }).setOrigin(0.5, 1).setPosition(0, 51)
                .setStroke(CSS_COLORS.black, 3).setShadow(1, 1, CSS_COLORS.black, 4, false, true);
            const quantity = scene.add.text(47, -47, `${item.num ?? 0}`, {
                fontFamily: 'Arial', fontSize: '18px', fontStyle: 'bold', fill: CSS_COLORS.white
            }).setOrigin(1, 0).setStroke(CSS_COLORS.black, 5);
            cell.add([...cellChildren, icon, name, quantity]);
            grid.add(cell);
        });
        updateScroll();
    };
    modal.refresh = () => {
        inventory = getInventory();
        items = getTabItems();
        renderItems();
    };
    renderItems();

    const insideViewport = (pointer) =>
        pointer.x >= scene.scale.width / 2 - viewportWidth / 2
        && pointer.x <= scene.scale.width / 2 + viewportWidth / 2
        && pointer.y >= scene.scale.height / 2 - 195
        && pointer.y <= scene.scale.height / 2 + 215;
    const onWheel = (pointer, currentlyOver, deltaX, deltaY) => {
        if (modal.active && insideViewport(pointer)) {
            scrollY += deltaY;
            updateScroll();
        }
    };
    let dragPointerId = null;
    let lastPointerY = 0;
    const onPointerDown = (pointer) => {
        if (!modal.active || !insideViewport(pointer)) return;
        dragPointerId = pointer.id;
        lastPointerY = pointer.y;
    };
    const onPointerMove = (pointer) => {
        if (dragPointerId !== pointer.id || !pointer.isDown) return;
        scrollY -= pointer.y - lastPointerY;
        lastPointerY = pointer.y;
        updateScroll();
    };
    const onPointerUp = (pointer) => {
        if (dragPointerId === pointer.id) dragPointerId = null;
    };
    scene.input.on('wheel', onWheel);
    scene.input.on('pointerdown', onPointerDown);
    scene.input.on('pointermove', onPointerMove);
    scene.input.on('pointerup', onPointerUp);
    modal.once('destroy', () => {
        scene.input.off('wheel', onWheel);
        scene.input.off('pointerdown', onPointerDown);
        scene.input.off('pointermove', onPointerMove);
        scene.input.off('pointerup', onPointerUp);
    });
    return modal;
}
function renderSubModalBar(scene, container, data){
    const items = container.items;
    if(data.amount!=null && data.maxAmount ){
        let tag = data.resource ?? LanguageData.getText('houseMember');
        if(data.state=='building'){
            tag = data.state;
        }

        items.bar.clear();
        const barData = renderPercentageBar(scene, data, items.startX+10, items.startY+70, 280, 10);
        items.bar = barData.bar;
        container.add(items.bar);
        items.resourceText.setText( `${tag}: ${barData.amount}/${barData.maxAmount}(${ Math.ceil(barData.percentage*1000)/10 }%)`)
        
    }else{
        items.bar.setVisible(false);
        items.resourceText.setText( `resource: ${data.resource}`);
    }
    return container;
}
export function renderingPercentBar( scene, data ){
    const startX = data.startX?? 0;
    const startY = data.startY?? 0;
    const width = data.width ?? 100;
    const height = data.height ?? 10;

    const color = data.color ?? COLORS.progressGreenLegacy; 
    const halfColor = data.halfColor ?? COLORS.progressGreenLegacy;
    const overColor = data.overColor ?? COLORS.progressAlert;
    

    const percentage = data.amount / data.maxAmount ; // 비율 계산 (0 ~ 1)       
    const bar = scene.add.graphics();
        bar.fillStyle( percentage>1? COLORS.progressOver: COLORS.progressTrack, 1); // 어두운 회색 배경
    bar.fillRect(startX, startY, width, height);
    // [잔여량 게이지 상자] 게이지가 차오르는 색상 (예: 녹색 COLORS.progressGreenLegacy)
    if (percentage > 0) {
        bar.fillStyle( percentage>1?  overColor : ( percentage >= 0.5 ? halfColor : color), 1); 
        bar.fillRect(startX, startY, width * (percentage>1? Phaser.Math.Clamp( percentage-1,0,1) : percentage ), height);
    }
    return {bar:bar, amount:data.amount, maxAmount:data.maxAmount, percentage:percentage};
    
}
function renderPercentageBar(scene,  data, startX, startY, width, height=10){
    const amount = data.state=='building'? data.buildTime : data.amount;
    const maxAmount= data.state=='building'? data.maxBuildTime : data.maxAmount;

    const percentage = amount / maxAmount ?? 0 // 비율 계산 (0 ~ 1)          
    const bar = scene.add.graphics();
    bar.fillStyle(COLORS.progressTrack, 1); // 어두운 회색 배경
    bar.fillRect(startX, startY, width, height);
    // [잔여량 게이지 상자] 게이지가 차오르는 색상 (예: 녹색 COLORS.progressGreenLegacy)
    if (percentage > 0) {
        bar.fillStyle(COLORS.progressGreenLegacy, 1); 
        bar.fillRect(startX, startY, width * percentage, height);
    }
    return {bar:bar, amount:amount, maxAmount:maxAmount, percentage:percentage};
}
function findSameIDcontainer(scene, id){
    for(let i = 0 ; i< scene.subTileInfoContainerArray.length ; i++){
        if(scene.subTileInfoContainerArray[i].id == id) {
            return scene.subTileInfoContainerArray[i];
        }
    }
}
