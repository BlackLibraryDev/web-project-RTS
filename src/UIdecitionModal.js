import { GameData, resData } from "./core/data.js";
import { LanguageData } from "./translate.js";

export function makeDeciitonModal(scene, type = '', options= {}, onConfirm =null , onConfirm2=null){

    if(scene.decisionContainer!=null) {
        scene.decisionContainer.destroy();
        scene.decisionContainer = null;  
    };
    const container  = scene.add.container(scene.scale.width/2, scene.scale.height/2).setDepth(20);


    if(type == 'capture'){
        options.width = 600;
        options.height = 360;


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
        fill: '#ffffff',
        align: 'center',
        padding:{ x: 2, y: 2 }
    } 
    const fontStyle ={
        fontFamily:'Arial',
        fontSize: '20px',
        fill: '#ffffff',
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

    
    const menuBg = scene.add.rectangle(-width/2,-height/2 +50, width , height ,0x000000,0.7).setStrokeStyle(2,0xffffff)
    .setInteractive().setOrigin(0); // 뒤쪽 인게임 클릭 차단;
    // 어두운 반투명 배경 레이어 (화면 전체 덮기)
    const overlay = scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, 0x000000, 0.1)
    .setInteractive({ useHandCursor: true });
    overlay.on('pointerdown', () => {
        closeModal();
    }); 

    const titleTxt = scene.add.text(0,startY+30, titleMessage ,TitlefontStyle).setOrigin(0.5,0);

    const subTxt = scene.add.text(0, startY+80, infoMessage, fontStyle).setOrigin(0.5,0);
    
    const Btconfirm = scene.makeButton(0, startY+height-30, 200, 40, LanguageData.getText('confirm'), {color:0x2cb9ff});
    const Bt_A = scene.makeButton(-90, startY+height-30, 160, 40, LanguageData.getText('confirm'), {color:0x2cb9ff});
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
    if(type == 'capture'){
        confirm_add =  makeCaptureModal(scene,container, options);
    }
        
    Btconfirm.on('pointerdown', ()=>{
        if(onConfirm) onConfirm();
        closeModal();
    });
    Bt_A.on('pointerdown', ()=>{
        if(onConfirm) onConfirm();
        if(confirm_add) confirm_add();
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

    
   
    
    scene.decisionContainer = container;
    
    return container;
}
function makeCaptureModal(scene, container, options ){

    const fontStyle ={
        fontFamily:'Arial',
        fontSize: '20px',
        fill: '#ffffff',
        align: 'center',
        padding:{ x: 2, y: 2 },
    } 

    const res = resData.getRes(GameData.saveData.storageID);
    //console.log(res.pop)
    //데이터 가공
    if(options.pop.length>0){
        container.items.subText.text += `그들은 당신을 환영하지 않을 것입니다.\n`;
    }
    
    let num = 1;
    const func = (value = 0)=>{
        if(value>0){
            if(num< res.pop.length) num++
        }else if(value<0){
            if(num>1) num--;
        }
        text2.text = `라이플맨(${num}/${res.pop.length})`;
    }
    const confirm = () =>{
        //돌려 줄 함수
        if(num>0){
            for(let n = 0; n < num ; n++){
                const person = res.pop[n];
                person.house = '';
                options.pop.push( person );
                for( let i = 0 ; i < options.pop.length ; i++){
                    if(options.pop[i] == person) {
                        options.pop.splice(i,1);
                        break
                    }
                }
            }
        }
        scene.calculateData();
        scene.forceUpdateTileInfo();
        scene.renderResourceBar();
    }

    const ct = scene.add.container(-160,0);

    const box = scene.add.rectangle(0, 40,200,80 ,0x000000,0.7).setStrokeStyle(2,0xffffff).setOrigin(0,0);
    const text = scene.add.text(0, 40, '병력 파견', fontStyle).setOrigin(0,0);
    const text2 = scene.add.text(5, 80, '라이플맨 (1/4)', fontStyle).setOrigin(0,0).setFontSize(24);

    const weapon = scene.add.rectangle(210, 40,100,80 ,0x000000,0.7).setStrokeStyle(2,0xffffff).setOrigin(0,0);
    const weaponText = scene.add.text(210, 40, '무기', fontStyle).setOrigin(0,0);
     const weaponText2 = scene.add.text(215, 80, 'AKM', fontStyle).setOrigin(0,0).setFontSize(24);;

    const btDown= scene.makeButton(-30 ,80, 40,40, '-');
    btDown.on('pointerdown', () => {
        func(-1);
    });
    const btUp = scene.makeButton(340,80, 40,40, '+');
    btUp.on('pointerdown', () => {
        func(1);
    });

    ct.add([box, text, text2, weapon, weaponText, weaponText2, btUp, btDown]);

    func();
    container.add(ct);

    return confirm;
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
            fill: '#ffffff',
            align: 'center',
            padding:{ x: 2, y: 2 }
        } 
         const fontStyle ={
            fontFamily:'Arial',
            fontSize: '20px',
            fill: '#ffffff',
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

        
        const menuBg = scene.add.rectangle(-width/2,-height/2 +50, width , height ,0x000000,0.7).setStrokeStyle(2,0xffffff)
        .setInteractive().setOrigin(0); // 뒤쪽 인게임 클릭 차단;
        // 어두운 반투명 배경 레이어 (화면 전체 덮기)
        const overlay = scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, 0x000000, 0)
        .setInteractive({ useHandCursor: true });
        overlay.on('pointerdown', () => {
            closeModal();
        }); 

        const titleTxt = scene.add.text(0,startY+30, titleMessage ,TitlefontStyle).setOrigin(0.5,0);

        const subTxt = scene.add.text(0, startY+80, infoMessage, fontStyle).setOrigin(0.5,0);
        
        const Btconfirm = scene.makeButton(0, startY+height-30, 200, 40, LanguageData.getText('confirm'), {color:0x2cb9ff});
        const Bt_A = scene.makeButton(-90, startY+height-30, 160, 40, LanguageData.getText('confirm'), {color:0x2cb9ff});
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