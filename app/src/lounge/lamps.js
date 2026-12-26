// Lamps with a shade throw their light up and down and only a little through the cloth. three.js has no such light, so its point light
// is taught to: `distance` says how steep the way out at the top is, `decay` the same at the bottom (as cosines; 2 is shut), and
// with a negative `distance` there is no shade, and light goes everywhere but where a shadowed lamp already shines.
// three.js builds its programs out of parts that are there once for the whole app, and the player on its shelf has to look as ever. So the lounge's own parts
// are only in place while `lamplit` does something.
import * as THREE from 'three';

const all = THREE.ShaderChunk, own = {}, a = all.lights_pars_begin.indexOf('void getPointLightInfo'), b = all.lights_pars_begin.indexOf('#endif', a);
own.lights_pars_begin = `${all.lights_pars_begin.slice(0, a)}void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
    vec3 lVector = pointLight.position - geometryPosition; float d2 = dot( lVector, lVector );
    light.direction = lVector / sqrt( max( d2, 0.0001 ) );
    float up = - dot( light.direction, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );
    float most = pointLight.distance, least = pointLight.decay;
    float out_ = most < 0.0 ? 1.0 - smoothstep( least - 0.08, least + 0.08, - up ) : 0.10 + smoothstep( most - 0.13, most + 0.09, up ) + smoothstep( least - 0.13, least + 0.09, - up );
    light.color = pointLight.color * out_ / max( d2, 4.0 );
    light.visible = d2 < 4000.0;
  }
${all.lights_pars_begin.slice(b)}
bool arrives( const in IncidentLight light, const in vec3 normal ) { return max( light.color.r, max( light.color.g, light.color.b ) ) > 0.0004 && dot( light.direction, normal ) > - 0.15; }`;

// where one shadow lies over another a thin line of light came through
own.shadowmap_pars_fragment = all.shadowmap_pars_fragment.replace('( p_max - 0.3 ) / 0.65', '( p_max - 0.55 ) / 0.42');

// There are eight lights in a room, and hardly a spot that gets more than three. What a light doesn't reach isn't worked out for it, nor whether there's a shadow.
own.lights_fragment_begin = all.lights_fragment_begin.replaceAll('( directLight.visible && receiveShadow )', '( directLight.visible && receiveShadow && arrives( directLight, geometryNormal ) )').replaceAll('RE_Direct( directLight,', 'if ( arrives( directLight, geometryNormal ) ) RE_Direct( directLight,');

let deep = 0;
export function lamplit(job) {
  const swap = () => { for (const k in own) [all[k], own[k]] = [own[k], all[k]]; };
  if (!deep++) swap();
  try { return job(); } finally { if (!--deep) swap(); }
}
