let liveViewer;
let viewerVersion = 0;
const liveCanvas = document.querySelector('#live-skin');
const stage = liveCanvas.parentElement;
const capeSource = document.querySelector('#cape-source');
const spin = document.querySelector('#spin-button');
const side = document.querySelector('#cape-side');
let capeTextures = {};
let facingBack = false;

function imageFrom(url) {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url.replace(/^http:/, 'https:');
  return image.decode().then(() => image);
}

function setFacing(back) {
  facingBack = back;
  liveViewer.playerWrapper.rotation.y = 0;
  liveViewer.playerObject.rotation.y = back ? Math.PI + 0.22 : 0.22;
  side.textContent = back ? 'Front side' : 'Cape side';
}

async function setupViewer(profile) {
  const version = ++viewerVersion;
  const still = document.querySelector('#body-render');
  still.hidden = false;
  liveCanvas.hidden = true;
  spin.disabled = side.disabled = capeSource.disabled = true;
  spin.setAttribute('aria-pressed', 'false');
  capeSource.value = 'none';
  capeTextures = {};
  for (const option of capeSource.options) option.disabled = option.value !== 'none';
  try {
    liveViewer ??= new skinview3d.SkinViewer({ canvas: liveCanvas, width: stage.clientWidth, height: stage.clientHeight, zoom: 0.92 });
    liveViewer.controls.enableZoom = false;
    liveViewer.autoRotate = false;
    liveViewer.loadCape(null);
    const skin = await imageFrom(profile.textures?.skinUrl || '/missing-skin');
    if (version !== viewerVersion) return;
    liveViewer.loadSkin(skin);
    liveViewer.resetCameraPose();
    setFacing(false);
    liveViewer.setSize(stage.clientWidth, stage.clientHeight);
    still.hidden = true;
    liveCanvas.hidden = false;
    spin.disabled = side.disabled = false;
  } catch {
    if (version === viewerVersion) showToast('3D unavailable · showing skin preview');
    return;
  }
  const sources = { mojang: profile.textures?.capeUrl, optifine: '/api/optifine/' + profile.username };
  await Promise.all(Object.entries(sources).map(async ([name, url]) => {
    if (!url) return;
    try {
      let cape = await imageFrom(url);
      if (version !== viewerVersion) return;
      // OptiFine may omit transparent padding around its texture atlas.
      if (name === 'optifine' && cape.width !== cape.height * 2) {
        const padded = document.createElement('canvas');
        let width = 64;
        while (width < cape.width || width / 2 < cape.height) width *= 2;
        padded.width = width;
        padded.height = width / 2;
        padded.getContext('2d').drawImage(cape, 0, 0);
        cape = padded;
      }
      capeTextures[name] = cape;
      capeSource.querySelector('[value="' + name + '"]').disabled = false;
      capeSource.disabled = false;
      if (name === 'mojang' && capeSource.value === 'none' && !capeSource.matches(':focus')) {
        capeSource.value = name;
        liveViewer.loadCape(cape);
      }
    } catch { /* Unavailable provider stays disabled for this profile. */ }
  }));
}

spin.onclick = () => {
  liveViewer.autoRotate = !liveViewer.autoRotate;
  spin.setAttribute('aria-pressed', String(liveViewer.autoRotate));
};
side.onclick = () => {
  liveViewer.autoRotate = false;
  spin.setAttribute('aria-pressed', 'false');
  liveViewer.resetCameraPose();
  setFacing(!facingBack);
};
capeSource.onchange = () => liveViewer.loadCape(capeTextures[capeSource.value] || null);
new ResizeObserver(() => {
  if (stage.clientWidth && liveViewer) liveViewer.setSize(stage.clientWidth, stage.clientHeight);
}).observe(stage);

