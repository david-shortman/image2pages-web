import { useEffect, useMemo, useRef, useState } from 'react';
import {
  buildPdf,
  computeLayout,
  loadImage,
  PAGE_SIZE_LABELS,
  type Layout,
  type PageSizeKey,
  type Sizing,
} from './lib/tile';
import './App.css';

const PAGE_COUNT_OPTIONS = [1, 2, 4, 6, 8, 9, 12, 16];
type SizingMode = 'pages' | 'width' | 'height';

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [sizingMode, setSizingMode] = useState<SizingMode>('pages');
  const [pageCount, setPageCount] = useState(8);
  const [targetWidthIn, setTargetWidthIn] = useState(24);
  const [targetHeightIn, setTargetHeightIn] = useState(24);
  const [pageSize, setPageSize] = useState<PageSizeKey>('letter');
  const [marginIn, setMarginIn] = useState(0.25);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;
    setError(null);
    setPdfUrl((u) => {
      if (u) URL.revokeObjectURL(u);
      return null;
    });
    if (!file) {
      setImage(null);
      return;
    }
    (async () => {
      try {
        const img = await loadImage(file);
        createdUrl = img.src;
        if (!cancelled) setImage(img);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [file]);

  const sizing = useMemo<Sizing>(() => {
    if (sizingMode === 'width') return { kind: 'width', inches: targetWidthIn };
    if (sizingMode === 'height') return { kind: 'height', inches: targetHeightIn };
    return { kind: 'pages', pageCount };
  }, [sizingMode, pageCount, targetWidthIn, targetHeightIn]);

  const layout = useMemo<Layout | null>(() => {
    if (!image) return null;
    try {
      const l = computeLayout(image.width, image.height, sizing, pageSize, marginIn);
      setError(null);
      return l;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  }, [image, sizing, pageSize, marginIn]);

  const handleGenerate = async () => {
    if (!image || !layout || !file) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await buildPdf(image, layout);
      const ab = bytes.slice().buffer;
      const blob = new Blob([ab], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = url;
      setPdfUrl(url);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = () => {
    if (!pdfUrl || !file || !layout) return;
    const base = file.name.replace(/\.[^.]+$/, '');
    const totalPages = layout.grid.cols * layout.grid.rows;
    const a = document.createElement('a');
    a.href = pdfUrl;
    a.download = `${base} (${totalPages} pages).pdf`;
    a.click();
  };

  const handlePrint = () => {
    if (!pdfUrl) return;
    const w = window.open(pdfUrl, '_blank');
    if (w) w.focus();
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    setFile(f);
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const f = e.dataTransfer.files?.[0];
    if (f) setFile(f);
  };

  return (
    <div className="app">
      <header>
        <h1>image2pages</h1>
        <p className="tagline">
          Tile a large image across multiple printable pages — for stained glass, posters, banners, anything you need at scale.
        </p>
      </header>

      <section className="controls">
        <div
          className={`drop ${file ? 'has-file' : ''}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop}
        >
          <input id="file" type="file" accept="image/*" onChange={onFileChange} />
          <label htmlFor="file">
            {file ? <span>{file.name}</span> : <span>Drop an image here or click to choose</span>}
            {image && (
              <span className="dim">
                {image.width} × {image.height}px
              </span>
            )}
          </label>
        </div>

        <div className="row">
          <label>
            Sizing mode
            <select value={sizingMode} onChange={(e) => setSizingMode(e.target.value as SizingMode)}>
              <option value="pages">By page count</option>
              <option value="width">By printed width</option>
              <option value="height">By printed height</option>
            </select>
          </label>
          {sizingMode === 'pages' && (
            <label>
              Pages
              <select value={pageCount} onChange={(e) => setPageCount(parseInt(e.target.value, 10))}>
                {PAGE_COUNT_OPTIONS.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          {sizingMode === 'width' && (
            <label>
              Width (in)
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={targetWidthIn}
                onChange={(e) => setTargetWidthIn(parseFloat(e.target.value) || 0)}
              />
            </label>
          )}
          {sizingMode === 'height' && (
            <label>
              Height (in)
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={targetHeightIn}
                onChange={(e) => setTargetHeightIn(parseFloat(e.target.value) || 0)}
              />
            </label>
          )}
          <label>
            Page size
            <select value={pageSize} onChange={(e) => setPageSize(e.target.value as PageSizeKey)}>
              {(Object.keys(PAGE_SIZE_LABELS) as PageSizeKey[]).map((k) => (
                <option key={k} value={k}>
                  {PAGE_SIZE_LABELS[k]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Margin (in)
            <input
              type="number"
              min="0"
              step="0.05"
              value={marginIn}
              onChange={(e) => setMarginIn(Math.max(0, parseFloat(e.target.value) || 0))}
            />
          </label>
        </div>

        <div className="row actions">
          <button disabled={!image || busy} onClick={handleGenerate}>
            {busy ? 'Generating…' : 'Generate PDF'}
          </button>
          <button disabled={!pdfUrl} onClick={handleDownload}>
            Download
          </button>
          <button disabled={!pdfUrl} onClick={handlePrint}>
            Open / Print
          </button>
        </div>

        {error && <div className="error">{error}</div>}
      </section>

      {image && layout && (
        <section className="preview">
          <Preview image={image} layout={layout} />
          <div className="info">
            <div>
              <strong>Pages:</strong> {layout.grid.cols * layout.grid.rows} ({layout.grid.cols} ×{' '}
              {layout.grid.rows} {layout.grid.orient})
            </div>
            <div>
              <strong>Printed size:</strong> {(layout.grid.printedW / 72).toFixed(2)}″ ×{' '}
              {(layout.grid.printedH / 72).toFixed(2)}″
            </div>
          </div>
        </section>
      )}

      {pdfUrl && (
        <section className="pdf-preview">
          <h2>PDF preview</h2>
          <iframe src={pdfUrl} title="PDF preview" />
        </section>
      )}
    </div>
  );
}

function Preview({ image, layout }: { image: HTMLImageElement; layout: Layout }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const maxDisplay = 720;
    const displayScale = Math.min(1, maxDisplay / image.width);
    const dispW = Math.round(image.width * displayScale);
    const dispH = Math.round(image.height * displayScale);

    canvas.width = dispW;
    canvas.height = dispH;
    ctx.clearRect(0, 0, dispW, dispH);
    ctx.drawImage(image, 0, 0, dispW, dispH);

    const { grid, offsetX, offsetY } = layout;
    ctx.lineWidth = 1;
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = 'rgba(220, 38, 38, 0.85)';

    for (let c = 1; c < grid.cols; c++) {
      const xPts = c * grid.pw - offsetX;
      if (xPts <= 0 || xPts >= grid.printedW) continue;
      const xDisp = (xPts / grid.printedW) * dispW;
      ctx.beginPath();
      ctx.moveTo(xDisp + 0.5, 0);
      ctx.lineTo(xDisp + 0.5, dispH);
      ctx.stroke();
    }
    for (let r = 1; r < grid.rows; r++) {
      const yPts = r * grid.ph - offsetY;
      if (yPts <= 0 || yPts >= grid.printedH) continue;
      const yDisp = (yPts / grid.printedH) * dispH;
      ctx.beginPath();
      ctx.moveTo(0, yDisp + 0.5);
      ctx.lineTo(dispW, yDisp + 0.5);
      ctx.stroke();
    }
  }, [image, layout]);

  return <canvas ref={canvasRef} className="preview-canvas" />;
}
