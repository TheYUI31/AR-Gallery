
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MindARThree } from "mindar-image-three";

const status = document.getElementById("status");
const startButton = document.getElementById("start-button");
const panel = document.getElementById("transform-panel");

const scaleSlider = document.getElementById("scale-slider");
const rotationSlider = document.getElementById("rotation-slider");

const positionX = document.getElementById("position-x");
const positionY = document.getElementById("position-y");
const positionZ = document.getElementById("position-z");

const scaleValue = document.getElementById("scale-value");
const rotationValue = document.getElementById("rotation-value");

const autoRotate = document.getElementById("auto-rotate");
const resetButton = document.getElementById("reset-button");
const transformToggle =
    document.getElementById("transform-toggle");

transformToggle.addEventListener("click", () => {

    panel.hidden = !panel.hidden;

    transformToggle.textContent = panel.hidden
        ? "⚙ Transform"
        : "✕ Close";
});
// MindAR setup

const mindarThree = new MindARThree({
    container: document.getElementById("ar-container"),
    imageTargetSrc: "./assets/targets.mind",
    maxTrack: 1
});

const { renderer, scene, camera } = mindarThree;

// Lighting

const ambientLight = new THREE.HemisphereLight(
    0xffffff, 0x444444, 2
);

scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(
    0xffffff, 2
);

directionalLight.position.set(1, 3, 2);
scene.add(directionalLight);

// Marker

const anchor = mindarThree.addAnchor(0);

let targetVisible = false;

anchor.onTargetFound = () => {
    targetVisible = true;
    status.textContent = "Nissan Skyline R34";
};

anchor.onTargetLost = () => {
    targetVisible = false;
    status.textContent = "Scan the marker";
};

// Model hierarchy

const transformGroup = new THREE.Group();
const rotationGroup = new THREE.Group();
const scaleGroup = new THREE.Group();
const modelGroup = new THREE.Group();

anchor.group.add(transformGroup);
transformGroup.add(rotationGroup);
rotationGroup.add(scaleGroup);
scaleGroup.add(modelGroup);

// Model loading

const loader = new GLTFLoader();

let mixer;
let modelLoaded = false;

const clock = new THREE.Clock();

async function loadModel() {

    if (modelLoaded) return;

    const gltf = await loader.loadAsync(
        "./assets/models/skyline.glb"
    );

    const car = gltf.scene;

    const box = new THREE.Box3().setFromObject(car);

    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    // Center the model and align its bottom

    const centeredModel = new THREE.Group();

    centeredModel.position.set(
        -center.x,
        -box.min.y,
        -center.z
    );

    centeredModel.add(car);

    // Normalize size

    const baseScale = 0.8 / Math.max(
        size.x,
        size.y,
        size.z
    );

    modelGroup.scale.setScalar(baseScale);

    // Align model with marker surface

    modelGroup.rotation.x = Math.PI / 2;

    modelGroup.add(centeredModel);

    // Embedded animations

    if (gltf.animations.length > 0) {

        mixer = new THREE.AnimationMixer(car);

        mixer.clipAction(gltf.animations[0]).play();
    }

    modelLoaded = true;
}

// Transform controls

scaleSlider.addEventListener("input", () => {

    const value = Number(scaleSlider.value);

    scaleGroup.scale.setScalar(value / 100);

    scaleValue.textContent = `${value}%`;
});

rotationSlider.addEventListener("input", () => {

    const value = Number(rotationSlider.value);

    autoRotate.checked = false;

    rotationGroup.rotation.z =
        THREE.MathUtils.degToRad(value);

    rotationValue.textContent = `${value}°`;
});

function updatePosition() {

    transformGroup.position.set(
        Number(positionX.value),
        Number(positionY.value),
        Number(positionZ.value)
    );
}

positionX.addEventListener("input", updatePosition);
positionY.addEventListener("input", updatePosition);
positionZ.addEventListener("input", updatePosition);

// Reset

resetButton.addEventListener("click", () => {

    scaleSlider.value = 100;
    rotationSlider.value = 0;

    positionX.value = 0;
    positionY.value = 0;
    positionZ.value = 0;

    autoRotate.checked = false;

    scaleGroup.scale.setScalar(1);

    rotationGroup.rotation.set(0, 0, 0);

    transformGroup.position.set(0, 0, 0);

    scaleValue.textContent = "100%";
    rotationValue.textContent = "0°";
});

// Start AR

startButton.addEventListener("click", async () => {

    startButton.disabled = true;

    try {

        status.textContent = "Loading model...";

        await loadModel();

        await mindarThree.start();

        startButton.style.display = "none";

       panel.hidden = true;
       transformToggle.hidden = false;

        status.textContent = "Scan the marker";

        clock.start();

        renderer.setAnimationLoop(() => {

            const delta = Math.min(clock.getDelta(), 0.1);

            if (targetVisible) {

                if (autoRotate.checked) {

                    rotationGroup.rotation.z += delta * 0.5;

                    const degrees = Math.round(
                        THREE.MathUtils.radToDeg(
                            rotationGroup.rotation.z
                        )
                    );

                    const normalized =
                        ((degrees % 360) + 360) % 360;

                    rotationSlider.value = normalized;

                    rotationValue.textContent =
                        `${normalized}°`;
                }

                if (mixer) {
                    mixer.update(delta);
                }
            }

            renderer.render(scene, camera);
        });

    } catch (error) {

        console.error(error);

        status.textContent = error.message;

        startButton.disabled = false;
    }
});
