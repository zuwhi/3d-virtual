import { useRef, useState } from "react";
import { BUILDINGS } from "@/lib/virtual-company/buildings";
import { isEnterable } from "@/lib/virtual-company/interior";
import { CAPTION_MAX, PICTURE_SIZE, clampSize, pictureHeight, type Picture } from "@/lib/virtual-company/annotations";
import type { Annotations } from "./useAnnotations";
import { turnPicture } from "./WallPictures";

const NAMED_BUILDINGS = BUILDINGS.filter((building) => building.style.kind !== "vault");

// Size slider on a log scale, so small and very large pictures are both
// easy to set.
const LOG_MIN = Math.log(PICTURE_SIZE.min);
const LOG_MAX = Math.log(PICTURE_SIZE.max);
const toSlider = (width: number) => Math.round(((Math.log(width) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 1000);
const fromSlider = (value: number) => Math.exp(LOG_MIN + (value / 1000) * (LOG_MAX - LOG_MIN));
const metres = (width: number) => `${width < 10 ? width.toFixed(1) : Math.round(width)} m`;

const button =
  "rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const plain = `${button} bg-slate-100 text-slate-700 hover:bg-slate-200`;
const primary = `${button} bg-blue-500 text-white hover:bg-blue-600`;
const danger = `${button} bg-red-50 text-red-600 hover:bg-red-100`;

function Thumbnail({ src, className }: { src: string; className: string }) {
  return (
    <div
      className={`shrink-0 rounded-md bg-slate-200 bg-contain bg-center bg-no-repeat ${className}`}
      style={src ? { backgroundImage: `url("${src.replace(/"/g, "%22")}")` } : undefined}
    />
  );
}

const formatSize = (metres: number) => String(Math.round(metres * 100) / 100);

// One side of a picture, typed in metres. The text is kept while typing and
// applied whenever it reads as a number.
function SizeField({ label, value, onChange }: { label: string; value: number; onChange: (metres: number) => void }) {
  const [text, setText] = useState(formatSize(value));
  const [shown, setShown] = useState(value);
  // Follow changes made elsewhere (slider, the other side when locked).
  if (value !== shown) {
    setShown(value);
    setText(formatSize(value));
  }
  return (
    <label className="flex min-w-0 flex-1 flex-col gap-0.5 text-[11px] font-semibold text-slate-600">
      {label}
      <span className="flex items-center rounded-md border border-slate-300 bg-white pr-2 focus-within:border-blue-500">
        <input
          type="number"
          inputMode="decimal"
          min={PICTURE_SIZE.min}
          max={PICTURE_SIZE.max}
          step={0.1}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            const metres = Number(event.target.value);
            if (event.target.value !== "" && Number.isFinite(metres) && metres > 0) onChange(clampSize(metres));
          }}
          onBlur={() => setText(formatSize(value))}
          className="w-full min-w-0 bg-transparent px-2 py-1 text-xs font-semibold text-slate-800 outline-none"
        />
        <span className="text-[11px] text-slate-400">m</span>
      </span>
    </label>
  );
}

// Width and height of a picture. With the lock on, changing one side
// changes the other to keep the current proportions; the slider always
// scales both.
function SizeEditor({
  width,
  height,
  aspect,
  onChange,
}: {
  width: number;
  height: number;
  aspect: number;
  onChange: (width: number, height: number) => void;
}) {
  const [locked, setLocked] = useState(true);
  const ratio = width / height;
  const original = Math.abs(ratio - aspect) < 0.005;
  const scaleTo = (nextWidth: number) => {
    const factor = Math.min(nextWidth / width, PICTURE_SIZE.max / Math.max(width, height));
    onChange(clampSize(width * factor), clampSize(height * factor));
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-end gap-1.5">
        <SizeField label="Width" value={width} onChange={(w) => onChange(w, locked ? clampSize(w / ratio) : height)} />
        <button
          type="button"
          onClick={() => setLocked((current) => !current)}
          aria-pressed={locked}
          title={locked ? "Proportions locked: click to set width and height separately" : "Click to keep proportions"}
          className={`mb-0.5 rounded-md px-1.5 py-1 text-xs ${locked ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-400"}`}
        >
          {locked ? "🔒" : "🔓"}
        </button>
        <SizeField label="Height" value={height} onChange={(h) => onChange(locked ? clampSize(h * ratio) : width, h)} />
      </div>
      <input
        type="range"
        min={0}
        max={1000}
        value={toSlider(width)}
        onChange={(event) => scaleTo(fromSlider(Number(event.target.value)))}
        className="accent-blue-500"
        aria-label="Size"
      />
      <div className="flex items-center justify-between text-[11px] text-slate-500">
        <span>
          {metres(width)} × {metres(height)}
        </span>
        <button
          type="button"
          disabled={original}
          onClick={() => onChange(width, clampSize(width / aspect))}
          className="font-semibold text-blue-600 hover:text-blue-800 disabled:text-slate-300"
        >
          Original proportions
        </button>
      </div>
    </div>
  );
}

function SelectedPicture({ picture, annotations }: { picture: Picture; annotations: Annotations }) {
  const { updatePicture, removePicture, startMoving, setSelectedId } = annotations;
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-blue-200 bg-blue-50/60 p-2.5">
      <div className="flex items-center gap-2">
        <Thumbnail src={picture.imageUrl} className="h-12 w-12" />
        <input
          value={picture.label}
          maxLength={60}
          onChange={(event) => updatePicture(picture.id, { label: event.target.value })}
          className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-blue-500"
          aria-label="Picture name"
        />
      </div>
      <label className="flex flex-col gap-0.5 text-[11px] font-semibold text-slate-600">
        Caption
        <textarea
          value={picture.caption ?? ""}
          maxLength={CAPTION_MAX}
          rows={3}
          placeholder="Optional text shown under the picture"
          onChange={(event) => updatePicture(picture.id, { caption: event.target.value })}
          className="resize-y rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-normal text-slate-800 outline-none placeholder:text-slate-400 focus:border-blue-500"
        />
        <span className="self-end text-[10px] font-normal text-slate-400">
          {(picture.caption ?? "").length}/{CAPTION_MAX}
        </span>
      </label>
      <SizeEditor
        width={picture.width}
        height={pictureHeight(picture)}
        aspect={picture.aspect}
        onChange={(width, height) => updatePicture(picture.id, { width, height })}
      />
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" className={plain} onClick={() => updatePicture(picture.id, { quaternion: turnPicture(picture, Math.PI / (picture.mount === "stand" ? 12 : 2)) })}>
          ⟲ Turn left
        </button>
        <button type="button" className={plain} onClick={() => updatePicture(picture.id, { quaternion: turnPicture(picture, -Math.PI / (picture.mount === "stand" ? 12 : 2)) })}>
          ⟳ Turn right
        </button>
        <button type="button" className={primary} onClick={() => startMoving(picture.id)}>
          Move
        </button>
        <button type="button" className={danger} onClick={() => removePicture(picture.id)}>
          Delete
        </button>
      </div>
      <button type="button" className="text-[11px] font-semibold text-slate-500 hover:text-slate-700" onClick={() => setSelectedId(null)}>
        Done
      </button>
    </div>
  );
}

function PicturesTab({ annotations, layFlat, onLayFlat }: { annotations: Annotations; layFlat: boolean; onLayFlat: (value: boolean) => void }) {
  const { pictures, selectedId, setSelectedId, placement, startPlacing, cancelPlacing, sizePlacement, error } = annotations;
  const fileInput = useRef<HTMLInputElement>(null);
  const selected = pictures.find((picture) => picture.id === selectedId);

  return (
    <div className="flex flex-col gap-3">
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void startPlacing(file, file.name);
          event.target.value = "";
        }}
      />

      {placement ? (
        <div className="flex flex-col gap-2 rounded-xl border border-blue-200 bg-blue-50/60 p-2.5 text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <Thumbnail src={placement.imageUrl} className="h-10 w-10" />
            <p className="font-semibold leading-snug">
              {placement.pictureId ? "Moving picture." : "New picture."} Click a wall, roof or the ground to put it there.
            </p>
          </div>
          <SizeEditor width={placement.width} height={placement.height} aspect={placement.aspect} onChange={sizePlacement} />
          <p className="text-[11px] text-slate-500">
            Scroll or <b>[</b> <b>]</b> over the view to resize · <b>Esc</b> to cancel
          </p>
          <label className="flex items-center gap-2 text-[11px] font-semibold">
            <input type="checkbox" checked={layFlat} onChange={(event) => onLayFlat(event.target.checked)} className="accent-blue-500" />
            Lay flat on floors and roofs (otherwise a signboard)
          </label>
          <button type="button" className={plain} onClick={cancelPlacing}>
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <button type="button" className={`${primary} py-2`} onClick={() => fileInput.current?.click()}>
            + Add picture
          </button>
          <p className="text-center text-[11px] text-slate-500">or paste (Ctrl+V) or drop an image onto the view</p>
        </div>
      )}
      {error && <p className="rounded-md bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-600">{error}</p>}

      {selected && !placement && <SelectedPicture picture={selected} annotations={annotations} />}

      {pictures.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">On the site ({pictures.length})</p>
          <ul className="flex flex-col gap-1">
            {pictures.map((picture) => (
              <li key={picture.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(picture.id === selectedId ? null : picture.id)}
                  className={`flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left text-xs font-semibold ${
                    picture.id === selectedId ? "bg-blue-100 text-blue-800" : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <Thumbnail src={picture.imageUrl} className="h-8 w-8" />
                  <span className="min-w-0 flex-1 truncate">{picture.label || "Picture"}</span>
                  <span className="text-[10px] font-medium text-slate-400">{picture.mount === "stand" ? "sign" : "wall"}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {pictures.length === 0 && !placement && (
        <p className="text-[11px] text-slate-500">Click a picture in the view to select it.</p>
      )}
    </div>
  );
}

function NamesTab({
  annotations,
  insideId,
  onEnter,
}: {
  annotations: Annotations;
  insideId: string | null;
  onEnter: (id: string) => void;
}) {
  const { names, nameOf, renameBuilding, resetNames } = annotations;
  const [filter, setFilter] = useState("");
  const query = filter.trim().toLowerCase();
  const shown = NAMED_BUILDINGS.filter(
    (building) => !query || nameOf(building.id).toLowerCase().includes(query) || building.name.toLowerCase().includes(query),
  );

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11px] text-slate-500">Or click a name tag in the view to rename it.</p>
      <input
        value={filter}
        onChange={(event) => setFilter(event.target.value)}
        placeholder="Search buildings…"
        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs outline-none focus:border-blue-500"
      />
      <ul className="flex flex-col gap-1">
        {shown.map((building) => (
          <li key={building.id} className="flex items-center gap-1.5">
            <input
              // Re-mount when renamed elsewhere (e.g. from the tag in the view).
              key={nameOf(building.id)}
              defaultValue={names[building.id] ?? ""}
              placeholder={building.name}
              maxLength={60}
              onBlur={(event) => renameBuilding(building.id, event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-800 outline-none placeholder:font-medium placeholder:text-slate-500 focus:border-blue-500"
              aria-label={`Name for ${building.name}`}
            />
            {isEnterable(building) && (
              <button
                type="button"
                title={insideId === building.id ? "You are inside" : "Go inside"}
                disabled={insideId === building.id}
                onClick={() => onEnter(building.id)}
                className="rounded-md px-1.5 py-1 text-xs text-blue-500 hover:bg-blue-50 disabled:text-slate-300"
              >
                ⤵
              </button>
            )}
            {names[building.id] && (
              <button
                type="button"
                title={`Back to "${building.name}"`}
                onClick={() => renameBuilding(building.id, "")}
                className="rounded-md px-1.5 py-1 text-xs text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ↺
              </button>
            )}
          </li>
        ))}
      </ul>
      {Object.keys(names).length > 0 && (
        <button type="button" className={plain} onClick={resetNames}>
          Reset all names
        </button>
      )}
    </div>
  );
}

export type EditorTab = "pictures" | "names";

// Side panel of edit mode: put up pictures, and rename buildings.
export default function EditorPanel({
  annotations,
  tab,
  onTab,
  layFlat,
  onLayFlat,
  insideId,
  onEnterBuilding,
  onClose,
}: {
  annotations: Annotations;
  tab: EditorTab;
  onTab: (tab: EditorTab) => void;
  layFlat: boolean;
  onLayFlat: (value: boolean) => void;
  insideId: string | null;
  onEnterBuilding: (id: string) => void;
  onClose: () => void;
}) {
  const tabButton = (id: EditorTab, label: string) => (
    <button
      type="button"
      onClick={() => onTab(id)}
      aria-pressed={tab === id}
      className={`flex-1 rounded-md py-1 text-xs font-semibold ${tab === id ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"}`}
    >
      {label}
    </button>
  );

  return (
    <aside className="absolute right-3 top-3 z-20 flex max-h-[calc(100dvh-1.5rem)] w-72 flex-col overflow-hidden rounded-2xl bg-white/95 shadow-lg backdrop-blur sm:right-4 sm:top-4 md:max-h-[calc(100dvh-16rem)]">
      <div className="flex items-center justify-between px-3 pb-2 pt-3">
        <h2 className="text-sm font-bold text-slate-800">Edit</h2>
        <button type="button" onClick={onClose} className="rounded-md px-2 py-0.5 text-xs font-semibold text-slate-500 hover:bg-slate-100" aria-label="Close editor">
          ✕
        </button>
      </div>
      <div className="mx-3 flex gap-1 rounded-lg bg-slate-100 p-0.5">
        {tabButton("pictures", "Pictures")}
        {tabButton("names", "Building names")}
      </div>
      <div className="overflow-y-auto p-3">
        {tab === "pictures" ? <PicturesTab annotations={annotations} layFlat={layFlat} onLayFlat={onLayFlat} /> : <NamesTab annotations={annotations} insideId={insideId} onEnter={onEnterBuilding} />}
      </div>
    </aside>
  );
}
