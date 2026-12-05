import {  GameData } from "./core/data.js";
import { createFacilityData } from './core/facilities.js';
import { LanguageData } from "./core/translate.js";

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
        fill: '#ffffff',
        padding:{ x: 2, y: 2 }
    } 

    const startX = 340-scene.scale.width/2;
    const startY = 150-scene.scale.height/2;
    const menuBg = scene.add.rectangle(startX,startY,300,400,0x000000,0.7).setStrokeStyle(2,0xffffff)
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
    const overlay = scene.add.rectangle(320, 0, scene.scale.width, scene.scale.height, 0x000000, 0)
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
        fill: '#ffffff',
        padding:{ x: 2, y: 2 }
    } 

    const items = container.items;
    const btMake = scene.makeButton(items.startX+150, items.startY+320, 260,80, ('schedule'),{color:0x2cb9ff});
    let bar = scene.add.graphics();

     const func = ()=>{
        //console.log(data.work)
        const txt = data.work!=null? data.work.tag :  'schedule';
        const color = data.work!=null? 0x000000 : 0x2cb9ff;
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

        const overlay = scene.add.rectangle(scene.scale.width/2, scene.scale.height/2, scene.scale.width, scene.scale.height, 0x000000, 0.5)
        .setInteractive({ useHandCursor: true });
        overlay.on('pointerdown', () => {
            container2.destroy();
        }); 
        const menuBg = scene.add.rectangle(scene.scale.width/2-width/2,scene.scale.height/2-height/2,width,height,0x000000,0.7).setStrokeStyle(2,0xffffff)
         .setOrigin(0); // 뒤쪽 인게임 클릭 차단;

        container2.add([overlay, menuBg]);

         const array =  data.workList ?? [];
        for(let i =0 ; i< array.length ; i++){
            const work = array[i];
            const workContainer = scene.add.container(0,0).setDepth(11);
            const bg = scene.add.rectangle(menuBg.x+10, menuBg.y+10 , 280, 70,0x000000,0.8).setStrokeStyle(2,0xffffff)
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
        fill: '#ffffff',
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

    for(let n = 0 ; n<addList.length; n++){
        const ct = scene.make_tileInfoContainer(1, addList[n], items.startX+15, items.startY +60 + n*60);
        ct.nameText.setText(  `+add ${LanguageData.getText( ct.itemData.tag )} `);
        const spent = ct.itemData.cost;
        let txt = ''
        if(spent!=null){
                Object.keys(spent).forEach((item) => {
                txt += `${item}: ${Math.abs(spent[item]) }`
                //spent[item] = -Math.abs(spent[item])
                
            });
        }
        
        ct.infoText.setText( txt );
        ct.off('pointerDown');
        ct.on('pointerdown', () => {
            //클릭 시 건물 추가
            const spent =ct.itemData.cost;
            if(spent!=null){
                Object.keys(spent).forEach((item) => {
                    //GameData.saveData[item] += spent[item] ;
                })
            }
            scene.tileData.facility.push( ct.itemData );
            
            //scene.registry.events.emit(GameEvents.TURN_END, false);
            scene.calculateData();
            scene.forceUpdateTileInfo();
            scene.renderResourceBar([null, spent ]);
            scene.renderSubTileInfo(null,false);
        });
        items.list.push( ct );
        container.add( ct );
    }
    return container;
}

function renderSubModal_house(scene, container, data, isReadOnly=false){
    const items = container.items;
    items.infoText.y = items.startY+100;
    items.resourceText.setVisible(true);
    const fontStyle ={
        fontFamily:'Arial',
        fontSize: '18px',
        fill: '#ffffff',
        padding:{ x: 2, y: 2 }
    } 

    let slots = [];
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

    const color = data.color ?? 0x00ff00; 
    const halfColor = data.halfColor ?? 0x00ff00;
    const overColor = data.overColor ?? 0xff0022;
    

    const percentage = data.amount / data.maxAmount ; // 비율 계산 (0 ~ 1)       
    const bar = scene.add.graphics();
    bar.fillStyle( percentage>1? 0xff6644: 0x333333, 1); // 어두운 회색 배경
    bar.fillRect(startX, startY, width, height);
    // [잔여량 게이지 상자] 게이지가 차오르는 색상 (예: 녹색 0x00ff00)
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
    bar.fillStyle(0x333333, 1); // 어두운 회색 배경
    bar.fillRect(startX, startY, width, height);
    // [잔여량 게이지 상자] 게이지가 차오르는 색상 (예: 녹색 0x00ff00)
    if (percentage > 0) {
        bar.fillStyle(0x00ff00, 1); 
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