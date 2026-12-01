const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
export const SolarEngine={
  // Modello indicativo: profilo giornaliero sinusoidale, nuvolosità, tilt e temperatura.
  power({wp,hour,cloud=20,tilt=30,temp=25}){if(!wp||hour<=6||hour>=19)return 0;const daylight=Math.sin(Math.PI*(hour-6)/13);const sunAltitude= Math.max(5,Math.sin(Math.PI*(hour-6)/13)*62);const idealTilt=90-sunAltitude;const incidence=Math.max(.15,Math.cos((Math.abs(tilt-idealTilt)*Math.PI)/180));const weather=1-clamp(cloud,0,100)*.0075;const tempFactor=1-Math.max(0,temp-25)*.004;return Math.max(0,wp*daylight*weather*incidence*.82*tempFactor)},
  profile(wp,cloud=20,tilt=30,temp=25){return Array.from({length:24},(_,hour)=>({hour,power:this.power({wp,hour,cloud,tilt,temp})}))},
  dailyWh(wp,cloud=20,tilt=30,temp=25){return this.profile(wp,cloud,tilt,temp).reduce((sum,p)=>sum+p.power,0)},
  batteryWh(ah,voltage){return Math.max(0,ah*voltage)},
  optimalTilt(latitude=43){return clamp(Math.round(Math.abs(latitude)*.7),10,60)}
};
