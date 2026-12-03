import { GameData, resData } from "./core/data.js";
import { LanguageData } from "./core/translate.js";

export function makeDeciitonModal(scene, type = '', options= {}, onConfirm =null , onConfirm2=null){

    if(scene.decisionContainer!=null) {
        scene.decisionContainer.destroy();
        scene.decisionContainer = null;  
    };
    scene.decisionContainer = scene.add.container(scene.scale.width/2, scene.scale.height/2).setDepth(20);


    if(type == 'capture'){
        options.width = 600;
        options.height = 300;


    }
    
    const width = options.width?? 400;
    const height = options.height?? 280;
    const startX = -width/2;
    const startY = -100;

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

    if(type == 'capture'){
        makeCaptureModal(scene,scene.decisionContainer, options);
    }
    return scene.decisionContainer;
}
function makeCaptureModal(scene, container, options ){
    const res = resData.getRes(GameData.saveData.storageID);
    //console.log(res)
    //데이터 가공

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