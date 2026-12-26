// Lamps with a shade throw their light up and down and only a little through the cloth. three.js has no such light, so its point light
// is taught to: `distance` says how steep the way out at the top is, `decay` the same at the bottom (as cosines; 2 is shut), and
// with a negative `distance` there is no shade, and light goes everywhere but where a shadowed lamp already shines.
import * as THREE from 'three';

const c = THREE.ShaderChunk, a = c.lights_pars_begin.indexOf('void getPointLightInfo'), b = c.lights_pars_begin.indexOf('#endif', a);
c.lights_pars_begin = `${c.lights_pars_begin.slice(0, a)}void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
    vec3 lVector = pointLight.position - geometryPosition; float d2 = dot( lVector, lVector );
    light.direction = lVector / sqrt( max( d2, 0.0001 ) );
    float up = - dot( light.direction, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );
    float most = pointLight.distance, least = pointLight.decay;
    float out_ = most < 0.0 ? 1.0 - smoothstep( least - 0.08, least + 0.08, - up ) : 0.10 + smoothstep( most - 0.13, most + 0.09, up ) + smoothstep( least - 0.13, least + 0.09, - up );
    light.color = pointLight.color * out_ / max( d2, 4.0 );
    light.visible = d2 < 4000.0;
  }
${c.lights_pars_begin.slice(b)}`;

// where one shadow lies over another a thin line of light came through
c.shadowmap_pars_fragment = c.shadowmap_pars_fragment.replace('( p_max - 0.3 ) / 0.65', '( p_max - 0.55 ) / 0.42');
