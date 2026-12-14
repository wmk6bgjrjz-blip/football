// Map math for Pin Drop: turning latitude/longitude into a spot on the map
// (and back again), and measuring the distance between two places.
// The map outlines in pindrop-maps.js were drawn with these same projections.
(function (root) {
  const RAD = Math.PI / 180;
  const EARTH_KM = 6371;

  // Albers equal-area conic: the usual map of the lower 48 states.
  function albers(spec) {
    const [p0, p1] = spec.parallels.map((d) => d * RAD);
    const n = (Math.sin(p0) + Math.sin(p1)) / 2;
    const c = 1 + Math.sin(p0) * (2 * n - Math.sin(p0));
    const r0 = Math.sqrt(c) / n;
    const turn = spec.rotate * RAD; // how far the map is turned so the middle of the US is straight up

    return {
      forward(lon, lat) {
        const l = (lon * RAD + turn) * n;
        const r = Math.sqrt(c - 2 * n * Math.sin(lat * RAD)) / n;
        return [spec.tx + spec.k * r * Math.sin(l), spec.ty - spec.k * (r0 - r * Math.cos(l))];
      },
      invert(x, y) {
        const px = (x - spec.tx) / spec.k;
        const r0y = r0 - (spec.ty - y) / spec.k;
        let l = Math.atan2(px, Math.abs(r0y)) * Math.sign(r0y);
        if (r0y * n < 0) l -= Math.PI * Math.sign(px) * Math.sign(r0y);
        const s = (c - (px * px + r0y * r0y) * n * n) / (2 * n);
        return [(l / n - turn) / RAD, Math.asin(Math.max(-1, Math.min(1, s))) / RAD];
      },
    };
  }

  // Natural Earth: a rounded world map that keeps continents looking natural.
  function naturalEarth(spec) {
    const rawY = (p) => {
      const p2 = p * p, p4 = p2 * p2;
      return p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
    };
    const yMax = rawY(Math.PI / 2); // the poles sit on the top and bottom edges
    return {
      forward(lon, lat) {
        const l = lon * RAD, p = lat * RAD;
        const p2 = p * p, p4 = p2 * p2;
        const x = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
        return [spec.tx + spec.k * x, spec.ty - spec.k * rawY(p)];
      },
      invert(x, y) {
        const px = (x - spec.tx) / spec.k;
        const py = Math.max(-yMax, Math.min(yMax, (spec.ty - y) / spec.k)); // stay on the globe
        let p = py;
        for (let i = 0; i < 25; i++) { // Newton's method: home in on the latitude
          const p2 = p * p, p4 = p2 * p2;
          const delta = (rawY(p) - py) /
            (1.007226 + p2 * (0.015085 * 3 + p4 * (-0.044475 * 7 + 0.028874 * 9 * p2 - 0.005916 * 11 * p4)));
          p -= delta;
          if (Math.abs(delta) < 1e-9) break;
        }
        const p2 = p * p;
        const l = px / (0.8707 + p2 * (-0.131979 + p2 * (-0.013791 + p2 * p2 * p2 * (0.003971 - 0.001529 * p2))));
        return [Math.max(-180, Math.min(180, l / RAD)), Math.max(-90, Math.min(90, p / RAD))];
      },
    };
  }

  function projection(spec) {
    if (spec.type === "albers") return albers(spec);
    if (spec.type === "naturalEarth") return naturalEarth(spec);
    throw new Error(`Unknown map projection: ${spec.type}`);
  }

  // Straight-line distance over the Earth's surface, in kilometres.
  function distanceKm(lat1, lon1, lat2, lon2) {
    const a = Math.sin((lat2 - lat1) * RAD / 2) ** 2 +
      Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin((lon2 - lon1) * RAD / 2) ** 2;
    return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  root.PinDropGeo = { projection, distanceKm };
})(typeof window !== "undefined" ? window : globalThis);
