import {makeStage} from '../../im-regen/src/world/stage.js';
const scenes={1:'hero',2:'guess',4:'pov',6:'design',8:'pilot',10:'finale'};
export function mount(canvas){
 const world=makeStage(canvas,{lecture:true});
 return {turn:world.turn,show(n){world.sync(scenes[n],{closing:n===10,proto:'window',outside:false,sitting:false,phase:0,transfer:0})},pause(flag){world.pause(flag)}};
}
