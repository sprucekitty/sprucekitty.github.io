/* One playback clock and one transition for manual and automatic card changes. */
(function(root){
  'use strict';
  class Playback {
    constructor({count,timing,onChange=()=>{},now=()=>performance.now(),set=(fn,ms)=>setTimeout(fn,ms),clear=id=>clearTimeout(id)}){
      Object.assign(this,{count,timing,onChange,now});
      this.set=(fn,ms)=>set(fn,ms);this.clear=id=>clear(id);
      this.index=0;this.phase='front';this.running=false;this.suspended=false;this.timer=null;
      this.remaining=timing.frontMs;this.startedAt=0;this.generation=0;this.target=null;this.direction=1;this.fromPhase='front';
    }
    get finished(){return this.index===this.count-1&&this.phase==='back'&&!this.running}
    snapshot(){return {index:this.index,phase:this.phase,running:this.running,finished:this.finished,remaining:this.timer===null?this.remaining:Math.max(0,this.remaining-(this.now()-this.startedAt)),target:this.target,direction:this.direction,fromPhase:this.fromPhase}}
    emit(reason){this.onChange(this.snapshot(),reason)}
    wrap(i){return (i%this.count+this.count)%this.count}
    cancel(){if(this.timer!==null){this.remaining=Math.max(0,this.remaining-(this.now()-this.startedAt));this.clear(this.timer);this.timer=null}this.generation++}
    arm(){
      if((!this.running&&this.phase!=='turn')||this.suspended||this.timer!==null)return;
      const gen=++this.generation;this.startedAt=this.now();
      this.timer=this.set(()=>{if(gen!==this.generation)return;this.timer=null;this.remaining=0;this.advance()},this.remaining);
    }
    enter(phase,reason){this.cancel();this.phase=phase;this.remaining=this.timing[phase+'Ms'];this.arm();this.emit(reason)}
    start(index=0,autoplay=true){this.cancel();this.index=this.wrap(index);this.running=autoplay;this.target=null;this.enter('front','start')}
    turn(target,direction){this.target=this.wrap(target);this.direction=direction;this.fromPhase=this.phase==='flip'?'back':this.phase;this.enter('turn','turn')}
    finishTurn(){this.index=this.target;this.target=null;this.enter('front','next')}
    advance(){
      if(this.phase==='front')this.enter('flip','flip');
      else if(this.phase==='flip'){if(this.index===this.count-1)this.running=false;this.enter('back','back')}
      else if(this.phase==='back')this.turn(this.index+1,1);
      else if(this.phase==='turn')this.finishTurn();
    }
    pause(){
      this.cancel();this.running=false;
      if(this.phase==='turn')this.finishTurn();
      else if(this.phase==='flip')this.enter('back','back');
      else this.emit('pause');
    }
    play(){if(this.phase==='turn'||this.running||this.finished)return;this.running=true;this.arm();this.emit('play')}
    toggle(){if(this.running)this.pause();else this.play()}
    suspend(){this.suspended=true;this.cancel()}
    resume(){this.suspended=false;this.arm()}
    select(index){
      if(this.phase==='turn')return;
      const target=this.wrap(index);this.running=false;this.cancel();
      if(target===this.index){if(this.phase==='flip')this.enter('back','back');else this.emit('pause');return}
      this.turn(target,target>this.index?1:-1);
    }
    step(direction){if(this.phase==='turn')return;this.running=false;this.turn(this.index+(direction>0?1:-1),direction>0?1:-1)}
    manualFlip(){if(this.phase==='turn')return;this.running=false;this.enter(this.phase==='front'?'back':'front','manualFlip')}
  }
  if(typeof module!=='undefined'&&module.exports)module.exports=Playback;else root.PostcardPlayback=Playback;
})(typeof window!=='undefined'?window:globalThis);
