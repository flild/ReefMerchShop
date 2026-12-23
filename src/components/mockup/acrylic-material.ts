import { MeshPhysicalMaterial } from 'three';

export function createAcrylicMaterial(opacity: number) {
  const material = new MeshPhysicalMaterial({
    transparent: true,
    opacity,
    depthWrite: false,
    ior: 1.49,
    roughness: 0.04,
  });

  // Keep the CSS backdrop visible through the canvas. Composite reflected light
  // over it separately from the faint tint instead of dimming the whole surface.
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
        float facing = saturate(dot(normal, geometryViewDir));
        float grazing = pow(1.0 - facing, 5.0);
        float tintAlpha = mix(opacity, 0.55, grazing);
        float peak = max(max(totalSpecular.r, totalSpecular.g), totalSpecular.b);
        float reflectionAlpha = 1.0 - exp(-peak * 2.0);
        vec3 reflectionColor = totalSpecular / max(peak, 0.0001);
        float acrylicAlpha = reflectionAlpha + tintAlpha * (1.0 - reflectionAlpha);
        vec3 acrylicColor = (
          reflectionColor * reflectionAlpha + diffuse * tintAlpha * (1.0 - reflectionAlpha)
        ) / max(acrylicAlpha, 0.0001);
        gl_FragColor = vec4(acrylicColor, acrylicAlpha);
      `,
    );
  };

  return material;
}
