import {readFile} from 'node:fs/promises'

export const fonts={Condensed:'barlow-condensed-latin-900-normal',Bold:'barlow-condensed-latin-700-normal',Wordmark:'barlow-condensed-latin-900-italic',Sans:'barlow-latin-600-normal',Mono:'ibm-plex-mono-latin-500-normal'}
export const fontFile=name=>'node_modules/@fontsource/'+name.split('-latin-')[0]+'/files/'+name+'.woff2'
export const sources=['concrete_layers_02','red_brick','corrugated_iron_02','rusty_metal_04','concrete_wall_008','cracked_concrete_02','concrete_debris','asphalt_04','gravel_floor_03','rock_face_03','weathered_brown_planks']
export const skies=['alps_field','quarry_03']
export async function credits(){
  const attribution=['BRUCHWERK','3D-Abrissspiel mit eigener Physik- und Grafikengine','',
    'Materialien und Panoramen','Poly Haven, CC0, https://polyhaven.com/license',
    ...[...sources,...skies].map(s=>'https://polyhaven.com/a/'+s),'','Schriften']
  for(const name of ['barlow','barlow-condensed','ibm-plex-mono']){
    attribution.push('@fontsource/'+name,await readFile('node_modules/@fontsource/'+name+'/LICENSE','utf8'),'')
  }
  return attribution.join('\n').trimEnd()+'\n'
}
