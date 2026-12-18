import React, { forwardRef, useEffect, useId, useImperativeHandle, useRef } from 'react';
import { colorset, poolToNotation } from './diceUtils.js';

// 3D dice tray built on @3d-dice/dice-box-threejs (three.js + cannon-es).
// The numbers are always decided by the caller: the physics only animates the
// throw and then the library rotates each die so it lands on the given face.
// The library is imported lazily, so it is downloaded only when a tray is shown.

// autoRoll: a pool to throw as soon as the tray is ready (used by the popup);
// onSettled is called once those dice stop.
const DiceTray = forwardRef(function DiceTray({ color, className, autoRoll, onSettled, scale = 90, sound = true }, ref) {
    const domId = `dice-tray-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
    const boxRef = useRef(null);
    const colorRef = useRef(color);
    const soundRef = useRef(sound);
    const onSettledRef = useRef(onSettled);
    onSettledRef.current = onSettled;
    // A roll asked for before the tray finished loading.
    const pendingRef = useRef(autoRoll?.length
        ? { pool: autoRoll, resolve: () => onSettledRef.current?.() }
        : null);

    useEffect(() => {
        let cancelled = false;
        let box = null;
        (async () => {
            const { default: DiceBox } = await import('@3d-dice/dice-box-threejs');
            if (cancelled) return;
            box = new DiceBox(`#${domId}`, {
                assetPath: '/dice/',   // sound files live in Frontend/public/dice/
                theme_customColorset: colorset(colorRef.current),
                theme_surface: 'green-felt',
                shadows: true,
                light_intensity: 0.9,
                gravity_multiplier: 400,
                baseScale: scale,
                strength: 1.2,
            });
            await box.initialize();
            if (cancelled) { dispose(box); return; }
            boxRef.current = box;
            // Sounds load in the background and only after the tray is up: a browser
            // may hold back audio preloading, and that must not keep the dice from rolling.
            box.loadSounds().then(() => { if (!cancelled) box.sounds = soundRef.current; }, () => {});
            if (pendingRef.current) {
                const { pool, resolve } = pendingRef.current;
                pendingRef.current = null;
                box.roll(poolToNotation(pool)).then(resolve, resolve);
            }
        })().catch((err) => console.error('Dice tray failed to load', err));

        return () => {
            cancelled = true;
            if (boxRef.current) dispose(boxRef.current);
            boxRef.current = null;
        };
        // The box is built once per mount; scale only matters at that moment.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [domId]);

    useEffect(() => {
        colorRef.current = color;
        boxRef.current?.updateConfig({ theme_customColorset: colorset(color) });
    }, [color]);

    useEffect(() => {
        soundRef.current = sound;
        const box = boxRef.current;
        if (box && box.sounds_table[box.surface]) box.sounds = sound;
    }, [sound]);

    useImperativeHandle(ref, () => ({
        // Throws the dice and resolves when they have settled.
        roll(pool) {
            if (!pool.length) return Promise.resolve();
            if (!boxRef.current) {
                return new Promise((resolve) => { pendingRef.current = { pool, resolve }; });
            }
            return boxRef.current.roll(poolToNotation(pool));
        },
        clear() { boxRef.current?.clearDice(); },
    }), []);

    return <div id={domId} className={className} />;
});

// The library has no teardown: free the WebGL context ourselves, because a
// browser allows only a handful of live contexts and the tray remounts often.
function dispose(box) {
    try {
        box.running = false;   // stops the library's animation loop
        box.setDimensions = () => {};   // its window-resize listener can't be removed; make it a no-op
        box.renderer.forceContextLoss();
        box.renderer.dispose();
        box.renderer.domElement.remove();
    } catch { /* already gone */ }
}

export default DiceTray;
