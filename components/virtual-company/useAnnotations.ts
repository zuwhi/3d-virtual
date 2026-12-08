import { useCallback, useEffect, useState } from "react";
import { BUILDINGS } from "@/lib/virtual-company/buildings";
import {
  PICTURE_SIZE,
  PICTURE_WIDTH,
  pictureHeight,
  clampSize,
  deletePicture,
  loadBuildingNames,
  loadPictures,
  newId,
  prepareImage,
  saveBuildingNames,
  savePicture,
  type Picture,
  type PictureMount,
  type PreparedImage,
  type Quat,
  type Vec3,
} from "@/lib/virtual-company/annotations";

const DEFAULT_NAMES = new Map(BUILDINGS.map((building) => [building.id, building.name]));

// A picture waiting to be put somewhere: a new image, or one already placed
// that is being moved.
export interface Placement {
  image: Blob;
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

// Building names and pictures added by the visitor, with the editing state
// (selection, picture being placed). Changes are saved as they are made.
// `defaultWidth`: width of a new picture, in metres.
export function useAnnotations(defaultWidth: number = PICTURE_WIDTH.wall) {
  const [names, setNames] = useState<Record<string, string>>({});
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [placement, setPlacement] = useState<Placement | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Load what was saved in this browser. Done after mount, as storage is
  // only available in the browser.
  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading browser storage after mount
    setNames(loadBuildingNames());
    loadPictures().then((stored) => {
      if (!cancelled) setPictures((current) => [...stored, ...current.filter((p) => !stored.some((s) => s.id === p.id))]);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Saves a picture; it stays on the site for this visit even if that fails.
  const store = useCallback((picture: Picture) => {
    savePicture(picture).catch((reason) => {
      console.warn("Could not save picture", reason);
      setError("Could not save the picture in this browser; it will be gone after a reload.");
    });
  }, []);

  const nameOf = useCallback((id: string) => names[id] ?? DEFAULT_NAMES.get(id) ?? id, [names]);

  // An empty name, or the original one, goes back to the original.
  const renameBuilding = useCallback((id: string, name: string) => {
    setNames((current) => {
      const next = { ...current };
      const trimmed = name.trim();
      if (!trimmed || trimmed === DEFAULT_NAMES.get(id)) delete next[id];
      else next[id] = trimmed;
      saveBuildingNames(next);
      return next;
    });
  }, []);

  const resetNames = useCallback(() => {
    setNames({});
    saveBuildingNames({});
  }, []);

  // Starts placing a new picture from an image file (file picker, paste or
  // drop).
  const startPlacing = useCallback(
    async (file: Blob, label?: string, width: number = defaultWidth) => {
      if (!file.type.startsWith("image/")) {
        setError("That file is not an image.");
        return;
      }
      try {
        const prepared: PreparedImage = await prepareImage(file, label?.replace(/.[^.]+$/, "") || "Picture");
        setError(null);
        setSelectedId(null);
        setPlacement({ ...prepared, width, height: width / prepared.aspect });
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
        image: picture.image,
        aspect: picture.aspect,
        label: picture.label,
        width: picture.width,
        height: pictureHeight(picture),
        pictureId: id,
      });
    },
    [pictures],
  );

  const cancelPlacing = useCallback(() => setPlacement(null), []);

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
        const picture: Picture = {
          id: newId(),
          ...prepared,
          width: clampSize(width),
          height: clampSize(width / prepared.aspect),
          createdAt: Date.now(),
          ...spot,
        };
        setError(null);
        setPictures((current) => [...current, picture]);
        store(picture);
        setSelectedId(picture.id);
      } catch {
        setError("Could not read that image.");
      }
    },
    [startPlacing, store],
  );

  // A placed picture dragged to another spot.
  const movePicture = useCallback(
    (id: string, spot: PlacementSpot) => {
      const picture = pictures.find((p) => p.id === id);
      if (!picture) return;
      const next = { ...picture, ...spot };
      setPictures((current) => current.map((p) => (p.id === id ? next : p)));
      store(next);
      setSelectedId(id);
    },
    [pictures, store],
  );

  const sizePlacement = useCallback((width: number, height: number) => {
    setPlacement((current) => (current ? { ...current, width: clampSize(width), height: clampSize(height) } : current));
  }, []);

  const place = useCallback(
    (spot: PlacementSpot) => {
      if (!placement) return;
      const existing = placement.pictureId ? pictures.find((p) => p.id === placement.pictureId) : undefined;
      const picture: Picture = existing
        ? { ...existing, ...spot, width: placement.width, height: placement.height }
        : {
            id: newId(),
            label: placement.label,
            image: placement.image,
            aspect: placement.aspect,
            width: placement.width,
            height: placement.height,
            createdAt: Date.now(),
            ...spot,
          };
      setPictures((current) => (existing ? current.map((p) => (p.id === picture.id ? picture : p)) : [...current, picture]));
      store(picture);
      setPlacement(null);
      setSelectedId(picture.id);
    },
    [placement, pictures, store],
  );

  const updatePicture = useCallback(
    (id: string, change: Partial<Omit<Picture, "id" | "image">>) => {
      const picture = pictures.find((p) => p.id === id);
      if (!picture) return;
      const next = { ...picture, ...change };
      setPictures((current) => current.map((p) => (p.id === id ? next : p)));
      store(next);
    },
    [pictures, store],
  );

  const removePicture = useCallback((id: string) => {
    setPictures((current) => current.filter((p) => p.id !== id));
    setSelectedId((current) => (current === id ? null : current));
    deletePicture(id).catch(() => undefined);
  }, []);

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
