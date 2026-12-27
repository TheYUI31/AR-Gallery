
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MindARThree } from "mindar-image-three";

const status = document.getElementById("status");
const startButton = document.getElementById("start-button");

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

// Model
const loader = new GLTFLoader();

let car;
let mixer;
let targetVisible = false;

const clock = new THREE.Clock();

anchor.onTargetFound = () => {
    targetVisible = true;
    status.textContent = "Nissan Skyline R34";
};

anchor.onTargetLost = () => {
    targetVisible = false;
    status.textContent = "Scan the marker";
};

startButton.addEventListener("click", async () => {
    startButton.disabled = true;

    try {
        status.textContent = "Loading model...";

        const gltf = await loader.loadAsync(
            "./assets/models/NissanR34_AR.glb"
        );

        car = gltf.scene;

        // Normalize model size
        const box = new THREE.Box3().setFromObject(car);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());

        car.position.sub(center);

        const pivot = new THREE.Group();
        pivot.add(car);

        const scale = 0.8 / Math.max(
            size.x, size.y, size.z
        );

        pivot.scale.setScalar(scale);

        // Orient the car above the marker
        pivot.rotation.x = Math.PI / 2;
        pivot.position.z = size.y * scale / 2;

        const rotatingGroup = new THREE.Group();
        rotatingGroup.add(pivot);

        anchor.group.add(rotatingGroup);

        // Play embedded animation if available
        if (gltf.animations.length > 0) {
            mixer = new THREE.AnimationMixer(car);
            mixer.clipAction(gltf.animations[0]).play();
        }

        await mindarThree.start();

        startButton.style.display = "none";
        status.textContent = "Scan the marker";

        renderer.setAnimationLoop(() => {
            const delta = clock.getDelta();

            if (targetVisible) {
                rotatingGroup.rotation.z += delta * 0.5;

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
