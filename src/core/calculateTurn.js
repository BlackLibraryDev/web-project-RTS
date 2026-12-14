import { GameData, addMenpower, getItem , pushItems, res0, resData } from "./data.js";
import { processFacilityTurn } from "./facilities.js";

export function objectCopy( object ){
    // 방법 A: 전개 연산자 (...) 사용
    //array.push({ ...Facility.GasTank });
    // 방법 B: Object.assign() 사용
    return { ... object}
   // return Object.assign({}, object);
}
/**
 * 배열에 아이템을 추가합니다.
 * - tag가 같더라도 type이 'foods'이고 freshDay가 다르면 별도 항목으로 추가
 * - 그 외(tag가 같고, foods가 아니거나 freshDay가 같은 경우)에는 num만 합산
 */


export function returnMapData(scene){
    const playerRes = resData.getRes( GameData.saveData.storageID);

    return playerRes;
}
export function calResourceData(scene, isTurnEnd=false){
    const data = GameData.saveData;

    
   // processFacilityTurn(facil, teamRes);

    //주석처리
    return;
}

export function calculateResourceData(scene, isTurnEnd=false){
    //자원 총합 계산
    const data = GameData.saveData;
    const playerRes = resData.getRes( data.storageID);

    const delta ={...res0};
    delta.pop = [];
    delta.foods=[];
    delta.miscs=[];


    
    resData.setResValue('house',0);
    resData.setResValue('labor',0);
    resData.setResValue('maxLabor',0);
    resData.setResValue('pop', []);

    
    /*
    resData.setResValue('houses', []); //집 배열 초기화

     for(let r = 0; r < scene.mapDatas.length; r++) {
        for(let q = 0; q < scene.mapDatas[r].length; q++) {
            const mapdata = scene.mapDatas[r][q];
            const facility = mapdata.facility;
            const res = resData.getRes(mapdata.storageID);
            //console.log(res.houses)
            for(let i = 0; i < facility.length ; i++){
                const facil = facility[i];
                if(facil.type=='house' && facil.state =='active'){
                   res.houses.push( facil );                    
                }
            }
        }
    }
    //con
    */

    for(let r = 0; r < scene.mapDatas.length; r++) {
        for(let q = 0; q < scene.mapDatas[r].length; q++) {
            const mapdata = scene.mapDatas[r][q];
            const facility = mapdata.facility;
            const garrison = mapdata.garrison;
            const team = mapdata.team;

            const res = resData.getRes(mapdata.storageID);
            //res.pop = [... res.pop , ...mapdata.pop];


            if(mapdata.pop){
                res.labor += mapdata.pop.length;
                res.maxLabor += mapdata.pop.length;
            }
            
        

            mapdata.house = 0;

            const workers = mapdata.pop ?? [];
            for(let i = 0; i < facility.length ; i++){
                const facil = facility[i];

                if (facil.type === 'resource' && (Number(facil.amount) || 0) <= 0) {
                    facility.splice(i, 1);
                    i--;
                    continue;
                }
                
                facil.radDebuf = (10-mapdata.rad)/10;

                if(facil.type=='house' && facil.state =='active'){
                    //집 계산
                    //if(facil.amount==0)
                    //facil.pop = [];
                    if(mapdata.pop.length>0){
                        for(const person of mapdata.pop){
                            if(facil.pop.length < facil.maxAmount && person.house == '' ){
                                person.house = facil.id;
                                facil.pop.push( person );
                                res.pop.push(person);
                            }
                            
                        }
                    }
                    
                    
                    facil.amount = facil.pop.length;
                    res.house+= facil.maxAmount;
                    mapdata.house += facil.maxAmount;
                    //res.maxLabor+= facil.maxAmount;
                    
                }
                
            }
            //if(team==1) console.table(workers)

            //노동자 투입
            for (let i = 0; i < facility.length; i++) {
                const facil = facility[i];
                if (facil.isWorkable) {
                    facil.labor = 0;
                }
            }
            workers.forEach(w => {
                // 이 타일의 시설에서 일하던 일꾼이라면 상태 초기화 (필요시 조건 추가)
                if(w.house !=''){
                    w.work = ''; 
                }else{
                    w.work = 'no house';
                }
                
            });

            // 2. 모든 일터에 1명씩 돌아가며(라운드 로빈) 남은 일꾼이 없을 때까지 배정
            let assignedInRound = true;

            while (assignedInRound) {
                assignedInRound = false;

                for (let i = 0; i < facility.length; i++) {
                    const facil = facility[i];
                    
                    // 가동 가능하고 아직 정원(facil.maxLabor)이 차지 않은 시설만 대상
                    if (facil.isWorkable && facil.labor < facil.maxLabor) {
                        // 유휴 일꾼(work === '') 1명 찾기
                        const idleWorker = mapdata.pop.find(w => w.work === '');
                        
                        if (idleWorker) {
                            idleWorker.work = facil.tag;
                            facil.labor++;
                            res.labor--;
                            //tileRes.labor--;
                            assignedInRound = true; // 이번 바퀴에 최소 1명 배정 성공 -> 다음 바퀴 계속 진행
                        }
                    }
                }
            }

            
           // if(team==1) console.table(workers)
        }
    }
    
    
    //console.warn( res );
    if(isTurnEnd){
        //턴 종료의 경우
        
        for(let r = 0; r < scene.mapDatas.length; r++) {
            for(let q = 0; q < scene.mapDatas[r].length; q++) {
                const mapdata = scene.mapDatas[r][q];
                const facility = mapdata.facility;
                //const garrison = mapdata.garrison;
                const team = mapdata.team;
                const tileRes = resData.getRes(mapdata.tileRes );

                for(let i = 0; i < facility.length ; i++){
                    const facil = facility[i];
                    processFacilityTurn(facil, mapdata);

                    //console.log(outputs)
                    
                    let laborToken = true;
                    
                    
                    if(facil.state=='building'){
                        laborToken=false;
                        facil.buildTime += facil.labor;
                        if(facil.buildTime >= facil.maxBuildTime){
                            facil.state = 'active';
                            facil.amount = 0;
                            if(facil.type=='house'){
                                facil.isWorkable=false;
                                const housingRes = resData.getRes(mapdata.storageID);
                                facil.pop ??= [];
                                for (const person of mapdata.pop ?? []) {
                                    if ((person.house === '' || person.house == null) && facil.pop.length < facil.maxAmount) {
                                        person.house = facil.id;
                                        person.work = '';
                                        facil.pop.push(person);
                                        housingRes.pop.push(person);
                                    }
                                }
                                facil.amount = facil.pop.length;
                                housingRes.house += Number(facil.maxAmount) || 0;
                                mapdata.house += Number(facil.maxAmount) || 0;
                            }
                        }
                    }

                    //시설 파괴
                    
                    if(facil.state =='active' && facil.amount<=0){

                        if(facil.type =='resource'){
                            facility.splice(i, 1);
                            i--;
                            continue;
                        }

                        if(facil.tag == 'radCleaner'){
                            if(facil.work.amount >= facil.work.maxAmount){
                                if(mapdata.rad >3){
                                    facil.work.amount=0;
                                }
                                if(mapdata.rad >2){
                                    mapdata.rad--;
                                }else{
                                    facil.work.amount = facil.work.maxAmount;
                                    facil.maxLabor = 0;
                                }
                                
                                //facil.state = 'demolition';
                            }
                        }
                        
                        
                    }


                    if(facil.state=='demolition'){
                        facil.amount -= facil.labor;
                        if(facil.amount <=0){
                            facil.state = 'destroy';
                            //파괴
                            
                            facility.splice(i,1);
                            i--;
                        }
                    }

                    
                }
                
            }
        }
        //data.foods = res[1].foods;

        for(let r = 0; r < scene.mapDatas.length; r++) {
            for(let q = 0; q < scene.mapDatas[r].length; q++) {
                const mapdata = scene.mapDatas[r][q];
                const facility = mapdata.facility;
                //const garrison = mapdata.garrison;
                const team = mapdata.team;
                //const tileRes = mapdata.res;
                //const res = resData.getRes(mapdata.storageID);

                //tileRes.foods.sort( (a,b) => a.freshDay - b.freshDay) ;//신선도 순으로 정렬

                for(let i = 0; i < facility.length ; i++){
                    const facil = facility[i];
                    
                    if(facil.type=='house'){
                        const array = [... mapdata.pop].sort((a, b) => a.hunger - b.hunger); //배고픔 순으로 정렬
                        for(let n =0 ; n< array.length ; n++){
                            const person = array[n];

                            let add = 0;
                            if(person.hunger >=3 && person.thirst>=3 ){
                                if(person.happy<10)person.happy++;
                            }else if(person.hunger <=0 || person.thirst<=0){
                                if(person.happy>0) person.happy--;
                            }

                            if(person.hunger>=0 ){
                                
                                if(team ==1 ){
                                    if( resData.hasAnyFoods(mapdata, 1) ){
                                        //
                                        //음식섭취
                                        if(person.hunger<5 && person.hunger< data.foodRestric){
                                            person.hunger++;
                                        }
                                        resData.consumeFoods(mapdata, 1 );
                                        //if(team ==1)  delta.food--;
                                    }else{
                                        if(person.hunger>0) person.hunger-= 0.5;
                                    
                                    }
 
                                }
                                
                            }
                            
                        }
                        //낮은 확률로 인구추가
                        /*
                        if(facil.pop.length < facil.maxAmount){
                            if(Math.random() < 0.1 && team==1){
                                const person = addMenpower(1);
                                facil.pop.push(person[0]);
                                console.warn(`${person[0].tag}(${person[0].age})가 새로 들어왔습니다` );
                            }
                        }*/
                        facil.amount = facil.pop.length;
                    }
                }
                const escapedPeople = mapdata.pop.filter((person) =>
                    Number(person.hunger) <= 0
                    || Number(person.thirst) <= 0
                    || Number(person.happy) <= 0
                );
                if (escapedPeople.length > 0) {
                    const escapedSet = new Set(escapedPeople);
                    for (const person of escapedPeople) {
                        if (team === 1) console.warn(`${person.tag}(${person.age})가 상태 악화로 탈주했습니다`);
                    }
                    mapdata.pop = mapdata.pop.filter((person) => !escapedSet.has(person));
                    for (const house of facility) {
                        if (house.type !== 'house' || !Array.isArray(house.pop)) continue;
                        house.pop = house.pop.filter((person) => !escapedSet.has(person));
                        house.amount = house.pop.length;
                    }
                    const ownerStats = resData.getRes(mapdata.storageID);
                    if (Array.isArray(ownerStats?.pop)) {
                        ownerStats.pop = ownerStats.pop.filter((person) => !escapedSet.has(person));
                    }
                }
                //아이템 신선도 감소
                
                
            }
        }
        for (const row of scene.mapDatas) {
            for (const tile of row ?? []) {
                const foods = tile?.res?.foods;
                if (!Array.isArray(foods)) continue;
                for (let i = foods.length - 1; i >= 0; i--) {
                    if (foods[i].freshDay != null) foods[i].freshDay--;
                    if (foods[i].freshDay < 0) foods[i].num = 0;
                    if ((Number(foods[i].num) || 0) <= 0) foods.splice(i, 1);
                }
                for (const type of ['miscs', 'weapons']) {
                    for (let i = (tile.res[type] ?? []).length - 1; i >= 0; i--) {
                        if ((Number(tile.res[type][i].num) || 0) <= 0) tile.res[type].splice(i, 1);
                    }
                }
            }
        }
    //console.table(res[1].foods);

        //턴 종료
    }

    return delta;
    //GameData.save();
}
