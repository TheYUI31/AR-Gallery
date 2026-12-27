
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MindARThree } from "mindar-image-three";

// Available models

const models = [
    {
        id: "skyline",
        name: "Nissan Skyline R34",
        path: "./assets/models/skyline.glb"
    },
    {
        id: "supra",
        name: "Toyota Supra",
        path: "./assets/models/supra.glb"
    }
];

// UI elements

const status = document.getElementById("status");
const startButton = document.getElementById("start-button");

const bottomMenu = document.getElementById("bottom-menu");

const panel = document.getElementById("transform-panel");
const transformToggle = document.getElementById("transform-toggle");

const catalogPanel = document.getElementById("catalog-panel");
const catalogToggle = document.getElementById("catalog-toggle");
const catalogClose = document.getElementById("catalog-close");

const modelList = document.getElementById("model-list");
const removeButton = document.getElementById("remove-button");

const scaleSlider = document.getElementById("scale-slider");
const rotationSlider = document.getElementById("rotation-slider");

const positionX = document.getElementById("position-x");
const positionY = document.getElementById("position-y");
const positionZ = document.getElementById("position-z");

const scaleValue = document.getElementById("scale-value");
const rotationValue = document.getElementById("rotation-value");

const autoRotate = document.getElementById("auto-rotate");
const resetButton = document.getElementById("reset-button");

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

let activeModel = null;
let currentObject = null;
let mixer = null;
let isLoading = false;

// Model hierarchy

const transformGroup = new THREE.Group();
const rotationGroup = new THREE.Group();
const scaleGroup = new THREE.Group();
const modelGroup = new THREE.Group();

anchor.group.add(transformGroup);
transformGroup.add(rotationGroup);
rotationGroup.add(scaleGroup);
scaleGroup.add(modelGroup);

const loader = new GLTFLoader();
const clock = new THREE.Clock();

// Status

function updateStatus() {

    if (isLoading) {
        status.textContent = "Loading model...";
        return;
    }

    if (!targetVisible) {
        status.textContent = "Scan the marker";
        return;
    }

    status.textContent = activeModel
        ? activeModel.name
        : "Select a model from the catalog";
}

anchor.onTargetFound = () => {
    targetVisible = true;
    updateStatus();
};

anchor.onTargetLost = () => {
    targetVisible = false;
    updateStatus();
};

// Menu controls

function closeMenus() {
    panel.hidden = true;
    catalogPanel.hidden = true;
}

transformToggle.addEventListener("click", () => {

    const wasHidden = panel.hidden;

    closeMenus();

    panel.hidden = !wasHidden;
});

catalogToggle.addEventListener("click", () => {

    const wasHidden = catalogPanel.hidden;

    closeMenus();

    catalogPanel.hidden = !wasHidden;
});

catalogClose.addEventListener("click", closeMenus);

// Reset transforms

function resetTransforms() {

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
}

resetButton.addEventListener("click", resetTransforms);

// Release model resources

function disposeModel(object) {

    const geometries = new Set();
    const materials = new Set();
    const textures = new Set();

    object.traverse((child) => {

        if (!child.isMesh) return;

        if (child.geometry) {
            geometries.add(child.geometry);
        }

        const meshMaterials = Array.isArray(child.material)
            ? child.material
            : [child.material];

        meshMaterials.forEach((material) => {

            if (!material) return;

            materials.add(material);

            Object.values(material).forEach((value) => {

                if (value && value.isTexture) {
                    textures.add(value);
                }
            });
        });
    });

    textures.forEach(texture => texture.dispose());
    materials.forEach(material => material.dispose());
    geometries.forEach(geometry => geometry.dispose());
}

// Remove current model

function removeModel() {

    if (mixer) {

        mixer.stopAllAction();
        mixer.uncacheRoot(mixer.getRoot());

        mixer = null;
    }

    if (currentObject) {

        modelGroup.remove(currentObject);

        disposeModel(currentObject);

        currentObject = null;
    }

    activeModel = null;

    resetTransforms();
    renderCatalog();
    updateStatus();
}

removeButton.addEventListener("click", () => {

    if (isLoading) return;

    removeModel();
    closeMenus();
});

// Load selected model

async function loadModel(modelId) {

    if (isLoading) return;

    const model = models.find(
        item => item.id === modelId
    );

    if (!model) return;

    if (activeModel?.id === modelId) {
        closeMenus();
        return;
    }

    isLoading = true;

    renderCatalog();
    updateStatus();

    try {

        const gltf = await loader.loadAsync(model.path);

        const car = gltf.scene;

        const box = new THREE.Box3().setFromObject(car);

        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());

        const centeredModel = new THREE.Group();

        centeredModel.position.set(
            -center.x,
            -box.min.y,
            -center.z
        );

        centeredModel.add(car);

        const baseScale = 0.8 / Math.max(
            size.x,
            size.y,
            size.z
        );

        // Remove previous model after loading succeeds

        removeModel();

        modelGroup.scale.setScalar(baseScale);
        modelGroup.rotation.x = Math.PI / 2;

        modelGroup.add(centeredModel);

        currentObject = centeredModel;
        activeModel = model;

        // Embedded animations

        if (gltf.animations.length > 0) {

            mixer = new THREE.AnimationMixer(car);

            mixer.clipAction(gltf.animations[0]).play();
        }

        resetTransforms();
        closeMenus();

    } catch (error) {

        console.error(error);

        alert(`Failed to load ${model.name}`);

    } finally {

        isLoading = false;

        renderCatalog();
        updateStatus();
    }
}

// Generate catalog

function renderCatalog() {

    modelList.innerHTML = "";

    models.forEach((model) => {

        const isActive = activeModel?.id === model.id;

        const card = document.createElement("div");
        card.className = "model-card";

        const info = document.createElement("div");
        info.className = "model-info";

        const title = document.createElement("h3");
        title.textContent = model.name;

        const description = document.createElement("p");

        description.textContent = isActive
            ? "Currently active"
            : "Available";

        info.append(title, description);

        const button = document.createElement("button");

        button.textContent = isActive
            ? "Active"
            : "Add";

        button.disabled = isActive || isLoading;

        button.addEventListener("click", () => {
            loadModel(model.id);
        });

        card.append(info, button);
        modelList.appendChild(card);
    });

    removeButton.disabled = !activeModel || isLoading;
    transformToggle.disabled = !activeModel || isLoading;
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

// Start AR

startButton.addEventListener("click", async () => {

    startButton.disabled = true;

    try {

        status.textContent = "Starting camera...";

        await mindarThree.start();

        startButton.style.display = "none";

        bottomMenu.hidden = false;

        closeMenus();

        renderCatalog();

        clock.start();

        renderer.setAnimationLoop(() => {

            const delta = Math.min(clock.getDelta(), 0.1);

            if (targetVisible && activeModel) {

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

        // Load default model

        await loadModel("skyline");

    } catch (error) {

        console.error(error);

        status.textContent = error.message;

        startButton.disabled = false;
    }
});
