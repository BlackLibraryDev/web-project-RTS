import { LanguageData } from "./core/translate.js";
import { COLORS, CSS_COLORS } from "./core/theme.js";

export function makeDeciitonModal(scene, type = '', options= {}, onConfirm =null , onConfirm2=null){

    if(scene.decisionContainer!=null) {
        scene.decisionContainer.destroy();
        scene.decisionContainer = null;  
    };
    const container  = scene.add.container(scene.scale.width/2, scene.scale.height/2).setDepth(20);


    if(type == 'capture' || type == 'garrison'){
        options.width = 640;
        options.height = 440;


    }
    
    const width = options.width?? 400;
    const height = options.height?? 280;
    const startX = -width/2;
    const startY = -height/2+40;

    const titleMessage = options.titleMessage?? '';
    const infoMessage = options.infoMessage ??'';

    
    const TitlefontStyle ={
        fontFamily:'Arial',
        fontSize: '28px',
        fill: CSS_COLORS.white,
        align: 'center',
        padding:{ x: 2, y: 2 }
    } 
    const fontStyle ={
        fontFamily:'Arial',
        fontSize: '20px',
        fill: CSS_COLORS.white,
        align: 'center',
        padding:{ x: 2, y: 2 },
        wordWrap: {
            width: width-20, // 줄바꿈이 일어날 최대 가로 너비 (픽셀)
            useAdvancedWrap: true // 한글/영문 단어 단위 줄바꿈 세부 설정 (선택 사항)
        }
    } 
    const closeModal = ()=>{
        scene.decisionContainer.destroy();
        scene.decisionContainer = null;  
    };

    
    const menuBg = scene.add.rectangle(-width/2,-height/2 +50, width , height ,COLORS.black,0.7).setStrokeStyle(2,COLORS.white)
    .setInteractive().setOrigin(0); // 뒤쪽 인게임 클릭 차단;
    // 어두운 반투명 배경 레이어 (화면 전체 덮기)
    const overlay = scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, COLORS.black, 0.1)
    .setInteractive({ useHandCursor: true });
    overlay.on('pointerdown', () => {
        closeModal();
    }); 

    const titleTxt = scene.add.text(0,startY+30, titleMessage ,TitlefontStyle).setOrigin(0.5,0);

    const subTxt = scene.add.text(0, startY+80, infoMessage, fontStyle).setOrigin(0.5,0);
    
    const Btconfirm = scene.makeButton(0, startY+height-30, 200, 40, LanguageData.getText('confirm'), {color:COLORS.primaryBlue});
    const Bt_A = scene.makeButton(-90, startY+height-30, 160, 40, LanguageData.getText('confirm'), {color:COLORS.primaryBlue});
    const Bt_B = scene.makeButton(+90, startY+height-30, 160, 40, LanguageData.getText('cancel'));

    container.items={
        titleText:titleTxt,
        subText:subTxt,
        btConfirm:Btconfirm,
        btA:Bt_A,
        btB:Bt_B
    }
     container.add( [overlay,  menuBg , titleTxt, subTxt,  Bt_A, Bt_B, Btconfirm]);

    let confirm_add = null;
    if(type == 'capture' || type == 'garrison'){
        confirm_add = makeCaptureModal(scene, container, options, type === 'capture');
    }
        
    const confirmSelection = ()=>{
        if(confirm_add && !confirm_add.canConfirm()) return;
        const result = onConfirm?.(confirm_add?.getSelection());
        if(result === false) return;
        closeModal();
    };
    Btconfirm.on('pointerdown', confirmSelection);
    Bt_A.on('pointerdown', ()=>{
        confirmSelection();
    });
    Bt_B.on('pointerdown', ()=>{
        if(onConfirm2) onConfirm2();
        closeModal();
    });
    if(onConfirm2 !=null){
        Btconfirm.setVisible(false);
    }else{
        Bt_A.setVisible(false);
        Bt_B.setVisible(false);
    }

    
   
    
    scene.decisionContainer = container;
    
    return container;
}
export const SQUAD_CAPACITY = 4;

function makeCaptureModal(scene, container, options, selectSquads) {
    const map = scene.scene.get('metaMap');
    const people = [];
    for (const row of map.mapDatas) {
        for (const tile of row) {
            if (tile.team !== 1) continue;
            if (options.sourceTile && tile !== options.sourceTile) continue;
            if (selectSquads) {
                for (const squad of tile.garrison ?? []) {
                    const unit = map.units.find((candidate) => candidate.unitData === squad);
                    if (squad.type === 'squad' && squad.team === 1 && unit && !unit.isMoving && !squad.captureTarget) {
                        people.push({ squad, sourceTile: tile });
                    }
                }
            } else {
                for (const person of tile.pop ?? []) people.push({ person, sourceTile: tile });
            }
        }
    }

    const selected = new Set();
    const pageSize = 5;
    let page = 0;
    const pageCount = Math.max(1, Math.ceil(people.length / pageSize));
    const style = { fontFamily: 'Arial', fontSize: '18px', fill: CSS_COLORS.white };
    const panel = scene.add.container(0, 0);
    const count = scene.add.text(-290, -57, '', style);
    const rows = scene.add.container(0, 0);
    const pageText = scene.add.text(0, 169, '', style).setOrigin(0.5);
    const costText = options.getDispatchCost ? scene.add.text(0, 194, '', { ...style, fontSize: '16px' }).setOrigin(0.5) : null;
    const previous = scene.makeButton(-110, 169, 42, 32, '‹');
    const next = scene.makeButton(110, 169, 42, 32, '›');
    panel.add([count, rows, pageText, previous, next]);
    if (costText) panel.add(costText);
    container.add(panel);

    function refresh() {
        const populationLabel = options.sourceTile ? '현재 타일 인구 ' : '소유 타일 인구 ';
        count.setText(selectSquads
            ? '선택 분대 ' + selected.size + '개  ·  파견 가능 ' + people.length + '개'
            : '분대 인원 ' + selected.size + '/' + SQUAD_CAPACITY + '  ·  ' + populationLabel + people.length + '명');
        pageText.setText((page + 1) + ' / ' + pageCount);
        if (costText) {
            const cost = options.getDispatchCost([...selected]);
            costText.setText(cost == null ? '파견 경로 없음' : '필요 연료 ' + cost);
        }
        previous.setAlpha(page > 0 ? 1 : 0.35);
        next.setAlpha(page + 1 < pageCount ? 1 : 0.35);
        rows.removeAll(true);
        if (!people.length) {
            rows.add(scene.add.text(0, 30, selectSquads ? '파견할 분대가 없습니다.' : '배정할 인구가 없습니다.', style).setOrigin(0.5));
            return;
        }
        people.slice(page * pageSize, (page + 1) * pageSize).forEach((entry, index) => {
            const y = -25 + index * 36;
            const active = selected.has(entry);
            const bg = scene.add.rectangle(-290, y, 580, 32,
                active ? COLORS.primaryBlue : COLORS.modalSurface, 0.95)
                .setOrigin(0).setStrokeStyle(1, COLORS.white)
                .setInteractive({ useHandCursor: true });
            bg.on('pointerdown', () => {
                if (selected.has(entry)) selected.delete(entry);
                else if (selectSquads || selected.size < SQUAD_CAPACITY) selected.add(entry);
                refresh();
            });
            const description = selectSquads
                ? (entry.squad.name ?? '분대') + '  ·  ' + (entry.squad.members?.length ?? 0) + '/' + SQUAD_CAPACITY + '명'
                : (entry.person.tag ?? '') + '  ·  ' + (entry.person.age ?? '?') + '세';
            const label = scene.add.text(-280, y + 5, (active ? '✓' : '□') + '  ' + description, style);
            const location = scene.add.text(278, y + 5,
                '(' + entry.sourceTile.q + ', ' + entry.sourceTile.r + ')', style).setOrigin(1, 0);
            rows.add([bg, label, location]);
        });
    }
    previous.on('pointerdown', () => { if (page > 0) { page--; refresh(); } });
    next.on('pointerdown', () => { if (page + 1 < pageCount) { page++; refresh(); } });
    refresh();
    return {
        canConfirm: () => selected.size > 0,
        getSelection: () => [...selected]
    };
}

export function makeTileDecisionModal(scene, titleMessage, infoMessage, onConfirm =null , onConfirm2=null){

        if(scene.decisionContainer!=null) {
          scene.decisionContainer.destroy();
          scene.decisionContainer = null;  
        };

        const width = 400;
        const height = 280;
        const startX = -width/2;
        const startY = -100;

        

        scene.decisionContainer = scene.add.container(scene.scale.width/2, scene.scale.height/2).setDepth(10);
        const TitlefontStyle ={
            fontFamily:'Arial',
            fontSize: '28px',
            fill: CSS_COLORS.white,
            align: 'center',
            padding:{ x: 2, y: 2 }
        } 
         const fontStyle ={
            fontFamily:'Arial',
            fontSize: '20px',
            fill: CSS_COLORS.white,
            align: 'center',
            padding:{ x: 2, y: 2 },
            wordWrap: {
                width: width-20, // 줄바꿈이 일어날 최대 가로 너비 (픽셀)
                useAdvancedWrap: true // 한글/영문 단어 단위 줄바꿈 세부 설정 (선택 사항)
            }
        } 
        const closeModal = ()=>{
          scene.decisionContainer.destroy();
          scene.decisionContainer = null;  
        };

        
        const menuBg = scene.add.rectangle(-width/2,-height/2 +50, width , height ,COLORS.black,0.7).setStrokeStyle(2,COLORS.white)
        .setInteractive().setOrigin(0); // 뒤쪽 인게임 클릭 차단;
        // 어두운 반투명 배경 레이어 (화면 전체 덮기)
        const overlay = scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, COLORS.black, 0)
        .setInteractive({ useHandCursor: true });
        overlay.on('pointerdown', () => {
            closeModal();
        }); 

        const titleTxt = scene.add.text(0,startY+30, titleMessage ,TitlefontStyle).setOrigin(0.5,0);

        const subTxt = scene.add.text(0, startY+80, infoMessage, fontStyle).setOrigin(0.5,0);
        
        const Btconfirm = scene.makeButton(0, startY+height-30, 200, 40, LanguageData.getText('confirm'), {color:COLORS.primaryBlue});
        const Bt_A = scene.makeButton(-90, startY+height-30, 160, 40, LanguageData.getText('confirm'), {color:COLORS.primaryBlue});
        const Bt_B = scene.makeButton(+90, startY+height-30, 160, 40, LanguageData.getText('cancel'));

        scene.decisionContainer.items={
            titleText:titleTxt,
            subText:subTxt,
            btConfirm:Btconfirm,
            btA:Bt_A,
            btB:Bt_B
        }
        
         
        Btconfirm.on('pointerdown', ()=>{
            if(onConfirm) onConfirm();
            closeModal();
        });
        Bt_A.on('pointerdown', ()=>{
            if(onConfirm) onConfirm();
            closeModal();
        });
        Bt_B.on('pointerdown', ()=>{
            if(onConfirm2) onConfirm2();
            closeModal();
        });
        if(onConfirm2 !=null){
            Btconfirm.setVisible(false);
        }else{
            Bt_A.setVisible(false);
            Bt_B.setVisible(false);
        }

        
        scene.decisionContainer.add( [overlay,  menuBg , titleTxt, subTxt,  Bt_A, Bt_B, Btconfirm]);
        return scene.decisionContainer;
    }
