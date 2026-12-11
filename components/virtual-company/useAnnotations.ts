import { useCallback, useEffect, useRef, useState } from "react";
import { BUILDINGS } from "@/lib/virtual-company/buildings";
import {
  PICTURE_SIZE,
  PICTURE_WIDTH,
  pictureHeight,
  clampSize,
  clearLegacyNames,
  deleteLegacyPicture,
  isTempId,
  loadLegacyNames,
  loadLegacyPictures,
  prepareImage,
  tempId,
  type Picture,
  type PictureMount,
  type Quat,
  type Vec3,
} from "@/lib/virtual-company/annotations";
import * as api from "@/lib/virtual-company/api";

const DEFAULT_NAMES = new Map(BUILDINGS.map((building) => [building.id, building.name]));

// Typing in a name or caption is saved once it pauses for this long.
const SAVE_DELAY_MS = 500;

let legacyImportStarted = false;

// A picture waiting to be put somewhere: a new image, or one already placed
// that is being moved.
export interface Placement {
  imageUrl: string;
  // The image file of a new picture, to upload once it is placed.
  file?: Blob;
  aspect: number;
  label: string;
  width: number;
  height: number;
  // Set when moving a picture that is already on the site.
  pictureId?: string;
}

export interface PlacementSpot {
  position: Vec3;
  quaternion: Quat;
  mount: PictureMount;
}

type PictureChange = Partial<Omit<Picture, "id" | "imageUrl">>;

// Building names and pictures, kept on the GAMA server, with the editing
// state (selection, picture being placed). Changes show at once and are
// saved in the background; a failed save shows in `error`.
// `defaultWidth`: width of a new picture, in metres.
export function useAnnotations(defaultWidth: number = PICTURE_WIDTH.wall) {
  const [names, setNames] = useState<Record<string, string>>({});
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Changes waiting to be sent, per picture and per building.
  const pictureSaves = useRef(new Map<string, { change: PictureChange; timer: ReturnType<typeof setTimeout> }>());
  const nameSaves = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // Pictures still uploading: changes made meanwhile, sent once the server
  // has given them an id, and whether they were deleted meanwhile.
  const uploading = useRef(new Map<string, { change: PictureChange; deleted: boolean }>());

  const fail = useCallback((reason: unknown) => {
    console.warn("Virtual Company: save failed", reason);
    setError(api.errorMessage(reason));
  }, []);

  // Uploads a new picture. Until the server answers it is on the site under
  // a temporary id; then it takes the server's id.
  const upload = useCallback(
    (picture: Picture, file: Blob) => {
      uploading.current.set(picture.id, { change: {}, deleted: false });
      api
        .createPicture(picture, file)
        .then((saved) => {
          const pending = uploading.current.get(picture.id);
          uploading.current.delete(picture.id);
          if (pending?.deleted) {
            api.deletePicture(saved.id).catch(fail);
            return;
          }
          // Keep the local image (already loaded) and any later edits.
          setPictures((current) => current.map((p) => (p.id === picture.id ? { ...p, id: saved.id } : p)));
          setSelectedId((current) => (current === picture.id ? saved.id : current));
          if (pending && Object.keys(pending.change).length) api.updatePicture(saved.id, pending.change).catch(fail);
        })
        .catch((reason) => {
          uploading.current.delete(picture.id);
          setPictures((current) => current.filter((p) => p.id !== picture.id));
          setSelectedId((current) => (current === picture.id ? null : current));
          fail(reason);
        });
    },
    [fail],
  );

  // Sends a change to a picture after a short pause, merged with others.
  const saveLater = useCallback(
    (id: string, change: PictureChange) => {
      const waiting = uploading.current.get(id);
      if (waiting) {
        waiting.change = { ...waiting.change, ...change };
        return;
      }
      const saves = pictureSaves.current;
      const queued = saves.get(id);
      if (queued) clearTimeout(queued.timer);
      const merged = { ...queued?.change, ...change };
      const timer = setTimeout(() => {
        saves.delete(id);
        api.updatePicture(id, merged).catch(fail);
      }, SAVE_DELAY_MS);
      saves.set(id, { change: merged, timer });
    },
    [fail],
  );

  // Moves names and pictures kept in this browser by earlier versions onto
  // the server, then removes them from the browser.
  const importLegacy = useCallback(
    async (serverNames: Record<string, string>) => {
      // Once per page load, even if the effect runs twice (Strict Mode).
      if (legacyImportStarted) return;
      legacyImportStarted = true;
      const legacyNames = loadLegacyNames();
      const missing = Object.entries(legacyNames).filter(([code, name]) => typeof name === "string" && !serverNames[code]);
      if (missing.length) {
        await Promise.all(missing.map(([code, name]) => api.saveBuildingName(code, name)));
        setNames((current) => ({ ...Object.fromEntries(missing), ...current }));
      }
      clearLegacyNames();

      for (const legacy of await loadLegacyPictures()) {
        const { image, ...rest } = legacy;
        const saved = await api.createPicture({ ...rest, imageUrl: "" }, image);
        await deleteLegacyPicture(legacy.id).catch(() => undefined);
        setPictures((current) => [...current, saved]);
      }
    },
    [],
  );

  // Load names and pictures from the server once the page is up.
  useEffect(() => {
    let cancelled = false;
    api
      .fetchBootstrap()
      .then((data) => {
        if (cancelled) return;
        setNames(data.names);
        setPictures((current) => [...data.pictures, ...current.filter((p) => !data.pictures.some((s) => s.id === p.id))]);
        return importLegacy(data.names);
      })
      .catch((reason) => {
        if (!cancelled) fail(reason);
      });
    return () => {
      cancelled = true;
    };
  }, [importLegacy, fail]);

  // Send anything still waiting when the page closes.
  useEffect(() => {
    const saves = pictureSaves.current;
    const flush = () => {
      for (const [id, { change, timer }] of saves) {
        clearTimeout(timer);
        api.updatePicture(id, change).catch(() => undefined);
      }
      saves.clear();
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  const nameOf = useCallback((id: string) => names[id] ?? DEFAULT_NAMES.get(id) ?? id, [names]);

  const saveNameLater = useCallback(
    (id: string, name: string | null) => {
      const timers = nameSaves.current;
      const queued = timers.get(id);
      if (queued) clearTimeout(queued);
      timers.set(
        id,
        setTimeout(() => {
          timers.delete(id);
          api.saveBuildingName(id, name).catch(fail);
        }, SAVE_DELAY_MS),
      );
    },
    [fail],
  );

  // An empty name, or the original one, goes back to the original.
  const renameBuilding = useCallback(
    (id: string, name: string) => {
      const trimmed = name.trim();
      const reset = !trimmed || trimmed === DEFAULT_NAMES.get(id);
      setNames((current) => {
        const next = { ...current };
        if (reset) delete next[id];
        else next[id] = trimmed;
        return next;
      });
      saveNameLater(id, reset ? null : trimmed);
    },
    [saveNameLater],
  );

  const resetNames = useCallback(() => {
    for (const id of Object.keys(names)) saveNameLater(id, null);
    setNames({});
  }, [names, saveNameLater]);

  // Starts placing a new picture from an image file (file picker, paste or
  // drop).
  const startPlacing = useCallback(
    async (file: Blob, label?: string, width: number = defaultWidth) => {
      if (!file.type.startsWith("image/")) {
        setError("That file is not an image.");
        return;
      }
      try {
        const prepared = await prepareImage(file, label?.replace(/.[^.]+$/, "") || "Picture");
        setError(null);
        setSelectedId(null);
        setPlacement((current) => {
          if (current?.file) URL.revokeObjectURL(current.imageUrl);
          return {
            imageUrl: URL.createObjectURL(prepared.image),
            file: prepared.image,
            aspect: prepared.aspect,
            label: prepared.label,
            width,
            height: width / prepared.aspect,
          };
        });
      } catch {
        setError("Could not read that image.");
      }
    },
    [defaultWidth],
  );

  // Picks up a placed picture to put it somewhere else.
  const startMoving = useCallback(
    (id: string) => {
      const picture = pictures.find((p) => p.id === id);
      if (!picture) return;
      setPlacement({
        imageUrl: picture.imageUrl,
        aspect: picture.aspect,
        label: picture.label,
        width: picture.width,
        height: pictureHeight(picture),
        pictureId: id,
      });
    },
    [pictures],
  );

  const cancelPlacing = useCallback(() => {
    setPlacement((current) => {
      if (current?.file) URL.revokeObjectURL(current.imageUrl);
      return null;
    });
  }, []);

  const resizePlacement = useCallback((factor: number) => {
    // Both sides scale together, kept within the size limits.
    setPlacement((current) => {
      if (!current) return current;
      const largest = Math.max(current.width, current.height) * factor;
      const smallest = Math.min(current.width, current.height) * factor;
      const fit = largest > PICTURE_SIZE.max ? PICTURE_SIZE.max / largest : smallest < PICTURE_SIZE.min ? PICTURE_SIZE.min / smallest : 1;
      return { ...current, width: current.width * factor * fit, height: current.height * factor * fit };
    });
  }, []);

  // Puts a new picture on the site and uploads it.
  const addPicture = useCallback(
    (picture: Picture, file: Blob) => {
      setError(null);
      setPictures((current) => [...current, picture]);
      setSelectedId(picture.id);
      upload(picture, file);
    },
    [upload],
  );

  // An image file dropped onto the view: put it straight up where it was
  // dropped, `width` metres wide, or start placing it if it was dropped
  // over the sky.
  const dropPicture = useCallback(
    async (file: File, spot: PlacementSpot | null, width: number) => {
      if (!spot) {
        await startPlacing(file, file.name, width);
        return;
      }
      if (!file.type.startsWith("image/")) {
        setError("That file is not an image.");
        return;
      }
      try {
        const prepared = await prepareImage(file, file.name.replace(/.[^.]+$/, "") || "Picture");
        addPicture(
          {
            id: tempId(),
            label: prepared.label,
            imageUrl: URL.createObjectURL(prepared.image),
            aspect: prepared.aspect,
            width: clampSize(width),
            height: clampSize(width / prepared.aspect),
            createdAt: Date.now(),
            ...spot,
          },
          prepared.image,
        );
      } catch {
        setError("Could not read that image.");
      }
    },
    [startPlacing, addPicture],
  );

  const updatePicture = useCallback(
    (id: string, change: PictureChange) => {
      setPictures((current) => current.map((p) => (p.id === id ? { ...p, ...change } : p)));
      saveLater(id, change);
    },
    [saveLater],
  );

  // A placed picture dragged to another spot.
  const movePicture = useCallback(
    (id: string, spot: PlacementSpot) => {
      updatePicture(id, spot);
      setSelectedId(id);
    },
    [updatePicture],
  );

  const sizePlacement = useCallback((width: number, height: number) => {
    setPlacement((current) => (current ? { ...current, width: clampSize(width), height: clampSize(height) } : current));
  }, []);

  const place = useCallback(
    (spot: PlacementSpot) => {
      if (!placement) return;
      setPlacement(null);
      if (placement.pictureId) {
        updatePicture(placement.pictureId, { ...spot, width: placement.width, height: placement.height });
        setSelectedId(placement.pictureId);
        return;
      }
      if (!placement.file) return;
      addPicture(
        {
          id: tempId(),
          label: placement.label,
          imageUrl: placement.imageUrl,
          aspect: placement.aspect,
          width: placement.width,
          height: placement.height,
          createdAt: Date.now(),
          ...spot,
        },
        placement.file,
      );
    },
    [placement, updatePicture, addPicture],
  );

  const removePicture = useCallback(
    (id: string) => {
      setPictures((current) => current.filter((p) => p.id !== id));
      setSelectedId((current) => (current === id ? null : current));
      const queued = pictureSaves.current.get(id);
      if (queued) {
        clearTimeout(queued.timer);
        pictureSaves.current.delete(id);
      }
      const waiting = uploading.current.get(id);
      if (waiting) waiting.deleted = true;
      else if (!isTempId(id)) api.deletePicture(id).catch(fail);
    },
    [fail],
  );

  return {
    names,
    nameOf,
    renameBuilding,
    resetNames,
    pictures,
    selectedId,
    setSelectedId,
    placement,
    startPlacing,
    startMoving,
    cancelPlacing,
    resizePlacement,
    sizePlacement,
    dropPicture,
    movePicture,
    place,
    updatePicture,
    removePicture,
    error,
    setError,
  };
}

export type Annotations = ReturnType<typeof useAnnotations>;
