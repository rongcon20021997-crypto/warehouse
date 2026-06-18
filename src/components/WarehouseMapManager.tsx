import { useState, useEffect, useMemo } from 'react';
import { supabase, type RackWithPosition, type WarehousePath } from '../lib/supabase';
import WarehouseMap3D, { GRID_COLS, GRID_ROWS } from './WarehouseMap3D';
import {
  Map as MapIcon, Trash2, Save, X, Route, Package, ChevronRight, Info, Palette, Grid3X3, RotateCcw, Move, FileJson, Copy,
} from 'lucide-react';

type Mode = 'view' | 'place' | 'path';
const PATH_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4'];

export default function WarehouseMapManager() {
  const [racks, setRacks] = useState<RackWithPosition[]>([]);
  const [paths, setPaths] = useState<WarehousePath[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedRackId, setSelectedRackId] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('view');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Place mode
  const [placeRackId, setPlaceRackId] = useState('');
  const [placeCol, setPlaceCol] = useState('A');
  const [placeRow, setPlaceRow] = useState(1);
  const [placeColSpan, setPlaceColSpan] = useState(1);
  const [placeRowSpan, setPlaceRowSpan] = useState(2);
  const [placeRotation, setPlaceRotation] = useState(0);

  // Path drawing
  const [pathName, setPathName] = useState('');
  const [pathColor, setPathColor] = useState('#3B82F6');
  const [pathPoints, setPathPoints] = useState<{ col: string; row: number }[]>([]);

  // JSON Modal State
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [activeJsonPath, setActiveJsonPath] = useState<WarehousePath | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => { fetchData(); }, []);

  async function fetchData() {
    setLoading(true);
    const [racksRes, pathsRes, cellsRes] = await Promise.all([
      supabase.from('racks').select('*').order('created_at', { ascending: true }),
      supabase.from('warehouse_paths').select('*').order('created_at', { ascending: true }),
      supabase.from('rack_cells').select('rack_id, occupied'),
    ]);
    if (racksRes.error || pathsRes.error) {
      setError((racksRes.error || pathsRes.error)!.message);
      setLoading(false);
      return;
    }
    const cellMap: Record<string, { total: number; occupied: number }> = {};
    for (const cell of cellsRes.data || []) {
      if (!cellMap[cell.rack_id]) cellMap[cell.rack_id] = { total: 0, occupied: 0 };
      cellMap[cell.rack_id].total++;
      if (cell.occupied) cellMap[cell.rack_id].occupied++;
    }
    setRacks((racksRes.data || []).map((r) => ({
      ...r,
      total_cells: cellMap[r.id]?.total ?? 0,
      occupied_cells: cellMap[r.id]?.occupied ?? 0,
    })));
    setPaths(pathsRes.data || []);
    setLoading(false);
  }

  const selectedRack = racks.find((r) => r.id === selectedRackId) ?? null;
  const placedRacks = racks.filter((r) => r.grid_col && r.grid_row);
  const unplacedRacks = racks.filter((r) => !r.grid_col || r.grid_row === 0);

  // Occupied cells map — exclude the rack currently being placed
  const occupiedGridCells = useMemo(() => {
    const set = new Set<string>();
    for (const r of racks) {
      if (!r.grid_col || !r.grid_row) continue;
      if (mode === 'place' && r.id === placeRackId) continue; // exclude rack being moved
      for (let ci = 0; ci < (r.grid_col_span || 1); ci++) {
        const colIdx = GRID_COLS.indexOf(r.grid_col) + ci;
        if (colIdx >= 0 && colIdx < GRID_COLS.length) {
          for (let ri = 0; ri < (r.grid_row_span || 1); ri++) {
            set.add(`${GRID_COLS[colIdx]}${r.grid_row + ri}`);
          }
        }
      }
    }
    return set;
  }, [racks, mode, placeRackId]);

  async function handlePlaceRack() {
    if (!placeRackId) { setError('Chọn kệ cần đặt'); return; }
    setError(null);
    setSaving(true);
    const { error } = await supabase.from('racks').update({
      grid_col: placeCol,
      grid_row: placeRow,
      grid_col_span: placeColSpan,
      grid_row_span: placeRowSpan,
      rotation: placeRotation,
    }).eq('id', placeRackId);
    setSaving(false);
    if (error) { setError(error.message); return; }
    await fetchData();
    setSelectedRackId(placeRackId);
    setMode('view');
  }

  async function handleRemoveRack() {
    if (!placeRackId) return;
    setSaving(true);
    await supabase.from('racks').update({
      grid_col: '',
      grid_row: 0,
      grid_col_span: 1,
      grid_row_span: 1,
      rotation: 0,
    }).eq('id', placeRackId);
    setSaving(false);
    await fetchData();
    setMode('view');
  }

  async function handleSavePath() {
    if (!pathName.trim()) { setError('Nhập tên đường đi'); return; }
    if (pathPoints.length < 2) { setError('Cần ít nhất 2 điểm'); return; }
    setError(null);
    setSaving(true);
    const { error } = await supabase.from('warehouse_paths').insert({
      name: pathName,
      color: pathColor,
      points: pathPoints.map((p) => ({ x: GRID_COLS.indexOf(p.col), y: p.row })),
      grid_points: pathPoints,
    });
    setSaving(false);
    if (error) { setError(error.message); return; }
    setPathName('');
    setPathPoints([]);
    setMode('view');
    await fetchData();
  }

  async function handleDeletePath(id: string) {
    await supabase.from('warehouse_paths').delete().eq('id', id);
    setPaths((prev) => prev.filter((p) => p.id !== id));
  }

  // Handle cell click from the 3D map
  function handleCellClick(col: string, row: number) {
    if (mode === 'place') {
      setPlaceCol(col);
      setPlaceRow(row);
    } else if (mode === 'path') {
      const exists = pathPoints.findIndex((p) => p.col === col && p.row === row);
      if (exists >= 0) {
        setPathPoints((prev) => prev.filter((_, i) => i !== exists));
      } else {
        setPathPoints((prev) => [...prev, { col, row }]);
      }
    }
  }

  // Live preview override for rack being placed/moved
  const racksFor3D = useMemo(() => {
    if (mode !== 'place' || !placeRackId) {
      return placedRacks;
    }
    const targetRack = racks.find((r) => r.id === placeRackId);
    if (!targetRack) return placedRacks;

    const otherPlaced = placedRacks.filter((r) => r.id !== placeRackId);
    const previewRack: RackWithPosition = {
      ...targetRack,
      grid_col: placeCol,
      grid_row: placeRow,
      grid_col_span: placeColSpan,
      grid_row_span: placeRowSpan,
      rotation: placeRotation,
    };
    return [...otherPlaced, previewRack];
  }, [racks, placedRacks, mode, placeRackId, placeCol, placeRow, placeColSpan, placeRowSpan, placeRotation]);

  // Highlight cells based on current mode
  const highlightCells = useMemo(() => {
    const cells: { col: string; row: number; color: string }[] = [];
    if (mode === 'place' && placeRackId) {
      for (let ci = 0; ci < placeColSpan; ci++) {
        const colIdx = GRID_COLS.indexOf(placeCol) + ci;
        if (colIdx >= 0 && colIdx < GRID_COLS.length) {
          for (let ri = 0; ri < placeRowSpan; ri++) {
            const r = placeRow + ri;
            if (r <= GRID_ROWS.length) {
              const thisCell = `${GRID_COLS[colIdx]}${r}`;
              const isOccupied = occupiedGridCells.has(thisCell);
              cells.push({ col: GRID_COLS[colIdx], row: r, color: isOccupied ? '#EF4444' : '#3B82F6' });
            }
          }
        }
      }
    } else if (mode === 'path') {
      for (const p of pathPoints) {
        cells.push({ col: p.col, row: p.row, color: pathColor });
      }
    }
    return cells;
  }, [mode, placeCol, placeRow, placeColSpan, placeRowSpan, placeRackId, pathPoints, pathColor, occupiedGridCells]);

  // Check if placement has collision
  const hasCollision = useMemo(() => {
    if (mode !== 'place' || !placeRackId) return false;
    return highlightCells.some((c) => c.color === '#EF4444');
  }, [highlightCells, mode, placeRackId]);

  // Enter place mode for a specific rack
  function enterPlaceMode(rackId: string) {
    const rack = racks.find((r) => r.id === rackId);
    if (!rack) return;
    setMode('place');
    setPlaceRackId(rack.id);
    setPlaceCol(rack.grid_col || 'A');
    setPlaceRow(rack.grid_row || 1);
    setPlaceColSpan(rack.grid_col_span || 1);
    setPlaceRowSpan(rack.grid_row_span || 2);
    setPlaceRotation(rack.rotation || 0);
    setError(null);
  }

  return (
    <div className="flex flex-col h-[calc(100vh-88px)]">
      {/* Toolbar */}
      <div className="bg-white border-b border-gray-200 px-4 py-2.5 flex items-center justify-between gap-4 flex-shrink-0">
        <div className="flex items-center gap-2">
          <MapIcon size={19} className="text-blue-600" />
          <h2 className="font-bold text-gray-900">Bản đồ kho 3D</h2>
          <span className="text-sm text-gray-400 ml-1">
            {placedRacks.length}/{racks.length} kệ · {paths.length} đường
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {(['view', 'place', 'path'] as Mode[]).map((m) => {
            const labels: Record<Mode, string> = { view: 'Xem', place: 'Đặt kệ', path: 'Vẽ đường' };
            const colors: Record<Mode, string> = {
              view: 'bg-blue-600',
              place: 'bg-indigo-600',
              path: 'bg-emerald-600',
            };
            const icons: Record<Mode, React.ReactNode> = {
              view: <MapIcon size={14} />,
              place: <Grid3X3 size={14} />,
              path: <Route size={14} />,
            };
            return (
              <button
                key={m}
                onClick={() => {
                  setMode(m);
                  setError(null);
                  if (m === 'place') setPlaceRackId('');
                  if (m === 'path') {
                    setPathName(`Đường đi ${paths.length + 1}`);
                  }
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${mode === m ? `${colors[m]} text-white shadow-sm` : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              >
                {icons[m]} {labels[m]}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border-b border-red-200 text-red-700 px-4 py-2 text-sm flex items-center gap-2 flex-shrink-0">
          <button onClick={() => setError(null)}><X size={15} /></button>
          {error}
        </div>
      )}

      <div className="flex flex-1 overflow-hidden">
        {/* 3D Canvas */}
        <div className="flex-1 relative bg-slate-100 overflow-hidden">
          {loading ? (
            <div className="absolute inset-0 flex items-center justify-center text-gray-400 text-sm">Đang tải...</div>
          ) : (
            <WarehouseMap3D
              racks={racksFor3D}
              paths={paths}
              selectedRackId={selectedRackId}
              onSelectRack={setSelectedRackId}
              highlightCells={highlightCells}
              pathPoints={mode === 'path' ? pathPoints : undefined}
              pathColor={mode === 'path' ? pathColor : undefined}
              interactiveMode={mode === 'view' ? null : mode}
              onCellClick={handleCellClick}
              occupiedCells={occupiedGridCells}
            />
          )}

          {/* Mode hint overlay */}
          {mode === 'place' && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-indigo-600/90 text-white text-xs px-4 py-2 rounded-full shadow backdrop-blur-sm flex items-center gap-2">
              <Move size={13} />
              {placeRackId
                ? 'Bấm vào ô trống trên bản đồ để chọn vị trí đặt kệ'
                : 'Chọn kệ cần đặt từ danh sách bên phải'}
            </div>
          )}
          {mode === 'path' && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-emerald-600/90 text-white text-xs px-4 py-2 rounded-full shadow backdrop-blur-sm flex items-center gap-2">
              <Route size={13} />
              Bấm vào các ô trên bản đồ theo thứ tự để vẽ đường đi
            </div>
          )}

          {/* Legend */}
          <div className="absolute bottom-3 left-3 bg-white/90 backdrop-blur rounded-xl border border-gray-200 p-3 shadow text-xs space-y-1.5">
            <div className="font-semibold text-gray-700 mb-1">Chú thích</div>
            <div className="flex items-center gap-2"><span className="w-3 h-2.5 rounded bg-emerald-500 inline-block" /> Còn trống</div>
            <div className="flex items-center gap-2"><span className="w-3 h-2.5 rounded bg-amber-500 inline-block" /> Nửa đầy</div>
            <div className="flex items-center gap-2"><span className="w-3 h-2.5 rounded bg-red-500 inline-block" /> Gần đầy</div>
            <div className="flex items-center gap-2"><span className="w-3 h-2.5 rounded bg-blue-600 inline-block" /> Đang chọn</div>
            {mode !== 'view' && (
              <div className="flex items-center gap-2"><span className="w-3 h-2.5 rounded bg-indigo-300 inline-block" /> Hover (có thể click)</div>
            )}
            <div className="text-gray-400 mt-1 pt-1 border-t">Kéo xoay · Scroll zoom · Pan</div>
          </div>
        </div>

        {/* Side Panel */}
        <div className="w-80 bg-white border-l border-gray-200 flex flex-col overflow-hidden flex-shrink-0">
          {/* VIEW mode */}
          {mode === 'view' && (
            <div className="flex flex-col h-full overflow-hidden">
              {selectedRack ? (
                <>
                  <div className="px-4 py-3 bg-blue-50 border-b border-blue-100 flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-blue-900">{selectedRack.name}</div>
                      <div className="text-xs text-blue-500 mt-0.5">
                        {selectedRack.grid_col && selectedRack.grid_row
                          ? `Ô ${selectedRack.grid_col}${selectedRack.grid_row}${(selectedRack.grid_col_span > 1 || selectedRack.grid_row_span > 1) ? ` · ${selectedRack.grid_col_span}×${selectedRack.grid_row_span} ô` : ''}`
                          : 'Chưa đặt vị trí'}
                      </div>
                    </div>
                    <button
                      onClick={() => setSelectedRackId(null)}
                      className="p-1 text-blue-400 hover:text-blue-600 rounded"
                    >
                      <X size={16} />
                    </button>
                  </div>
                  <div className="p-4 flex-1 overflow-y-auto space-y-3">
                    <div className="grid grid-cols-3 gap-2">
                      <InfoCard label="Dãy" value={String(selectedRack.aisle_count)} />
                      <InfoCard label="Tầng" value={String(selectedRack.level_count)} />
                      <InfoCard label="Ô/tầng" value={String(selectedRack.cell_count)} />
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3">
                      <div className="flex justify-between text-xs text-gray-500 mb-1">
                        <span>Tỷ lệ lấp đầy</span>
                        <span className="font-medium">{selectedRack.occupied_cells}/{selectedRack.total_cells}</span>
                      </div>
                      <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${(selectedRack.occupied_cells / Math.max(selectedRack.total_cells, 1)) * 100}%`,
                            backgroundColor:
                              selectedRack.occupied_cells / Math.max(selectedRack.total_cells, 1) > 0.8
                                ? '#EF4444'
                                : selectedRack.occupied_cells / Math.max(selectedRack.total_cells, 1) > 0.4
                                ? '#F59E0B' : '#10B981',
                          }}
                        />
                      </div>
                    </div>
                    <button
                      onClick={() => enterPlaceMode(selectedRack.id)}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-lg text-sm hover:bg-indigo-100 transition-colors"
                    >
                      <Move size={14} /> Đổi vị trí
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col h-full overflow-y-auto">
                  <div className="px-4 py-3 border-b border-gray-100">
                    <div className="font-semibold text-gray-800">Tổng quan kho</div>
                  </div>
                  <div className="p-4 space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <SummaryCard label="Tổng kệ" value={racks.length} color="blue" />
                      <SummaryCard label="Đã đặt" value={placedRacks.length} color="green" />
                      <SummaryCard label="Đường đi" value={paths.length} color="amber" />
                      <SummaryCard label="Ô đã dùng" value={racks.reduce((s, r) => s + r.occupied_cells, 0)} color="red" />
                    </div>
                    {unplacedRacks.length > 0 && (
                      <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                        <div className="text-xs font-semibold text-amber-800 mb-1 flex items-center gap-1">
                          <Info size={12} /> {unplacedRacks.length} kệ chưa đặt vị trí
                        </div>
                        {unplacedRacks.map((r) => (
                          <button
                            key={r.id}
                            onClick={() => enterPlaceMode(r.id)}
                            className="text-xs text-amber-600 flex items-center gap-1 mt-0.5 hover:text-amber-800 hover:underline w-full text-left"
                          >
                            <ChevronRight size={10} /> {r.name}
                          </button>
                        ))}
                      </div>
                    )}
                    <div>
                      <div className="text-xs font-semibold text-gray-600 mb-1.5">Danh sách kệ</div>
                      <div className="space-y-0.5">
                        {racks.map((r) => (
                          <button
                            key={r.id}
                            onClick={() => setSelectedRackId(r.id)}
                            className={`w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-gray-50 text-left transition-colors ${selectedRackId === r.id ? 'bg-blue-50 ring-1 ring-blue-200' : ''}`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Package size={13} className="text-gray-400 flex-shrink-0" />
                              <span className="text-xs font-medium text-gray-800 truncate">{r.name}</span>
                              {r.grid_col && r.grid_row ? (
                                <span className="text-[10px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded font-mono flex-shrink-0">
                                  {r.grid_col}{r.grid_row}
                                </span>
                              ) : (
                                <span className="text-[10px] bg-amber-50 text-amber-600 px-1.5 py-0.5 rounded flex-shrink-0">chưa đặt</span>
                              )}
                            </div>
                            <span className="text-[10px] text-gray-400 flex-shrink-0">{r.occupied_cells}/{r.total_cells}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Path list in view mode */}
                    {paths.length > 0 && (
                      <div>
                        <div className="text-xs font-semibold text-gray-600 mb-1.5">Đường đi ({paths.length})</div>
                        <div className="space-y-0.5">
                          {paths.map((p) => (
                            <div key={p.id} className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-gray-50">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
                                <span className="text-xs font-medium text-gray-800 truncate">{p.name}</span>
                                <span className="text-[10px] text-gray-400 flex-shrink-0">
                                  {(p.grid_points as { col: string; row: number }[]).length} điểm
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => {
                                    setActiveJsonPath(p);
                                    setShowJsonModal(true);
                                  }}
                                  className="px-2 py-0.5 text-[10px] bg-blue-50 hover:bg-blue-100 text-blue-600 rounded flex items-center gap-1 font-medium transition-all"
                                >
                                  <FileJson size={11} />
                                  JSON
                                </button>
                                <button onClick={() => handleDeletePath(p.id)} className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors">
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PLACE mode */}
          {mode === 'place' && (
            <div className="flex flex-col h-full overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 flex-shrink-0">
                <div className="font-semibold text-gray-800 flex items-center gap-2">
                  <Grid3X3 size={16} className="text-indigo-600" /> Đặt vị trí kệ
                </div>
                <p className="text-xs text-gray-500 mt-0.5">Chọn kệ rồi bấm vào ô trên bản đồ 3D</p>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {/* Rack selector as a clickable list */}
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1.5">Chọn kệ cần đặt</label>
                  <div className="space-y-1 max-h-40 overflow-y-auto border border-gray-200 rounded-lg p-1.5">
                    {racks.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          setPlaceRackId(r.id);
                          setPlaceCol(r.grid_col || 'A');
                          setPlaceRow(r.grid_row || 1);
                          setPlaceColSpan(r.grid_col_span || 1);
                          setPlaceRowSpan(r.grid_row_span || 2);
                          setPlaceRotation(r.rotation || 0);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs transition-all ${
                          placeRackId === r.id
                            ? 'bg-indigo-50 ring-1 ring-indigo-300 text-indigo-800 font-semibold'
                            : 'hover:bg-gray-50 text-gray-700'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Package size={12} className={placeRackId === r.id ? 'text-indigo-500' : 'text-gray-400'} />
                          <span className="truncate">{r.name}</span>
                        </div>
                        {r.grid_col && r.grid_row ? (
                          <span className="text-[10px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded font-mono flex-shrink-0">
                            {r.grid_col}{r.grid_row}
                          </span>
                        ) : (
                          <span className="text-[10px] bg-amber-50 text-amber-600 px-1.5 py-0.5 rounded flex-shrink-0">chưa đặt</span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {placeRackId && (
                  <>
                    {/* Current position */}
                    <div className="bg-indigo-50 rounded-lg p-3 border border-indigo-100">
                      <div className="text-xs font-semibold text-indigo-800 mb-2 flex items-center gap-1.5">
                        <Move size={12} />
                        Vị trí đặt kệ
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="bg-white text-indigo-700 px-3 py-1.5 rounded-lg text-sm font-mono font-bold border border-indigo-200 shadow-sm">
                          {placeCol}{placeRow}
                        </span>
                        <span className="text-xs text-indigo-600">
                          {placeColSpan}×{placeRowSpan} ô
                        </span>
                      </div>
                      <p className="text-[11px] text-indigo-500 mt-1.5">
                        Bấm vào ô trên bản đồ để thay đổi vị trí
                      </p>
                    </div>

                    {/* Size controls */}
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-xs font-medium text-gray-700 block mb-1">Rộng (cột)</label>
                        <input type="number" min={1} max={4} value={placeColSpan}
                          onChange={(e) => setPlaceColSpan(Math.max(1, Math.min(4, parseInt(e.target.value) || 1)))}
                          className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-700 block mb-1">Sâu (hàng)</label>
                        <input type="number" min={1} max={4} value={placeRowSpan}
                          onChange={(e) => setPlaceRowSpan(Math.max(1, Math.min(4, parseInt(e.target.value) || 1)))}
                          className="w-full px-2 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none" />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-700 block mb-1">Xoay kệ</label>
                        <button
                          type="button"
                          onClick={() => setPlaceRotation((prev) => (prev + 90) % 360)}
                          className="w-full flex items-center justify-center gap-1 px-2 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 bg-white font-medium h-[38px] mt-0.5"
                        >
                          <RotateCcw size={12} className="transform rotate-180 text-gray-500" />
                          {placeRotation}°
                        </button>
                      </div>
                    </div>

                    {hasCollision && (
                      <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 text-xs text-red-700 flex items-center gap-1.5">
                        <Info size={12} /> Vị trí này trùng với kệ khác!
                      </div>
                    )}

                    {/* Action buttons */}
                    <button
                      onClick={handlePlaceRack}
                      disabled={saving || hasCollision}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-lg font-medium text-sm hover:bg-indigo-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Save size={15} /> {saving ? 'Đang lưu...' : `Lưu vị trí ${placeCol}${placeRow}`}
                    </button>

                    {/* Remove from map button - only if rack is already placed */}
                    {racks.find((r) => r.id === placeRackId)?.grid_col && (
                      <button
                        onClick={handleRemoveRack}
                        disabled={saving}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-red-200 text-red-600 rounded-lg text-sm hover:bg-red-50 transition-colors disabled:opacity-50"
                      >
                        <Trash2 size={14} /> Gỡ khỏi bản đồ
                      </button>
                    )}
                  </>
                )}
              </div>
              <div className="px-4 py-3 border-t border-gray-100 flex-shrink-0">
                <button
                  onClick={() => { setMode('view'); setError(null); }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm hover:bg-gray-200 transition-colors"
                >
                  <RotateCcw size={14} /> Quay lại xem
                </button>
              </div>
            </div>
          )}

          {/* PATH mode */}
          {mode === 'path' && (
            <div className="flex flex-col h-full overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 flex-shrink-0">
                <div className="font-semibold text-gray-800 flex items-center gap-2">
                  <Route size={16} className="text-emerald-600" /> Vẽ đường di chuyển
                </div>
                <p className="text-xs text-gray-500 mt-0.5">Bấm các ô trên bản đồ 3D theo thứ tự</p>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">Tên đường</label>
                  <input
                    type="text"
                    value={pathName}
                    onChange={(e) => setPathName(e.target.value)}
                    placeholder="VD: Đường nhập hàng, Đường lấy hàng khu A..."
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1.5 flex items-center gap-1">
                    <Palette size={12} /> Màu đường
                  </label>
                  <div className="flex gap-1.5">
                    {PATH_COLORS.map((c) => (
                      <button
                        key={c}
                        onClick={() => setPathColor(c)}
                        className={`w-7 h-7 rounded-full border-2 transition-all ${pathColor === c ? 'border-gray-900 scale-125 shadow-md' : 'border-white shadow'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                {/* Path points list */}
                <div>
                  <div className="text-xs font-medium text-gray-700 mb-1.5 flex items-center justify-between">
                    <span>Các điểm đã chọn ({pathPoints.length})</span>
                    {pathPoints.length > 0 && (
                      <button
                        onClick={() => setPathPoints([])}
                        className="text-[11px] text-red-500 hover:text-red-700"
                      >
                        Xoá tất cả
                      </button>
                    )}
                  </div>
                  {pathPoints.length === 0 ? (
                    <div className="bg-gray-50 rounded-lg p-4 text-center">
                      <Route size={24} className="text-gray-300 mx-auto mb-1.5" />
                      <p className="text-xs text-gray-400">Bấm vào các ô trên bản đồ 3D</p>
                      <p className="text-xs text-gray-400">để thêm điểm theo thứ tự</p>
                    </div>
                  ) : (
                    <div className="bg-gray-50 rounded-lg p-2.5">
                      <div className="flex flex-wrap gap-1">
                        {pathPoints.map((p, i) => (
                          <span
                            key={i}
                            className="flex items-center gap-0.5 text-[11px] font-mono px-1.5 py-0.5 rounded border"
                            style={{ borderColor: pathColor, color: pathColor, backgroundColor: `${pathColor}15` }}
                          >
                            {i + 1}. {p.col}{p.row}
                            <button
                              onClick={() => setPathPoints((prev) => prev.filter((_, j) => j !== i))}
                              className="ml-0.5 opacity-60 hover:opacity-100"
                            >
                              <X size={9} />
                            </button>
                          </span>
                        ))}
                      </div>
                      {pathPoints.length >= 2 && (
                        <div className="text-[11px] text-gray-500 mt-2 pt-1.5 border-t border-gray-200 flex items-center gap-1">
                          <Route size={10} />
                          Đường: {pathPoints[0].col}{pathPoints[0].row} → {pathPoints[pathPoints.length - 1].col}{pathPoints[pathPoints.length - 1].row}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <button
                  onClick={handleSavePath}
                  disabled={saving || pathPoints.length < 2 || !pathName.trim()}
                  className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Save size={14} /> {saving ? 'Đang lưu...' : 'Lưu đường đi'}
                </button>
              </div>

              {/* Existing paths */}
              <div className="border-t border-gray-100 flex-shrink-0 max-h-44 overflow-y-auto">
                <div className="px-4 py-2 bg-gray-50 text-xs font-semibold text-gray-600">Đường đã tạo ({paths.length})</div>
                {paths.length === 0 ? (
                  <div className="px-4 py-3 text-xs text-gray-400">Chưa có đường nào</div>
                ) : paths.map((p) => (
                  <div key={p.id} className="px-4 py-2.5 flex items-center justify-between hover:bg-gray-50 border-b border-gray-50">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
                      <span className="text-sm text-gray-800 truncate">{p.name}</span>
                      <span className="text-[10px] text-gray-400 flex-shrink-0">
                        {(p.grid_points as { col: string; row: number }[]).length} điểm
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setActiveJsonPath(p);
                          setShowJsonModal(true);
                        }}
                        className="px-2 py-0.5 text-[10px] bg-blue-50 hover:bg-blue-100 text-blue-600 rounded flex items-center gap-1 font-medium transition-all"
                      >
                        <FileJson size={11} />
                        JSON
                      </button>
                      <button onClick={() => handleDeletePath(p.id)} className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="px-4 py-3 border-t border-gray-100 flex-shrink-0">
                <button
                  onClick={() => { setMode('view'); setPathPoints([]); setPathName(''); setError(null); }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-gray-100 text-gray-700 rounded-lg text-sm hover:bg-gray-200 transition-colors"
                >
                  <RotateCcw size={14} /> Quay lại xem
                </button>
              </div>
            </div>
          )}
      {/* JSON Modal */}
      {showJsonModal && activeJsonPath && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[9999] p-4 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-gray-100 flex flex-col max-h-[85vh]">
            {/* Modal header */}
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900 flex items-center gap-2">
                  <FileJson size={18} className="text-blue-600" />
                  JSON Thứ tự di chuyển qua các kệ
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">{activeJsonPath.name}</p>
              </div>
              <button
                onClick={() => { setShowJsonModal(false); setActiveJsonPath(null); }}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal body */}
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div className="text-xs text-gray-600 bg-blue-50 border border-blue-100 rounded-lg p-3">
                Danh sách các kệ dưới đây được trích xuất theo thứ tự các điểm của đường đi. Hệ thống tự động phát hiện kệ tại ô di chuyển hoặc ô hông kệ liền kề (bán kính 1 ô).
              </div>

              <div className="relative">
                <pre className="bg-slate-900 text-slate-100 text-xs p-4 rounded-xl font-mono overflow-x-auto max-h-64 select-all">
                  {JSON.stringify(getRackSequence(activeJsonPath.grid_points as any, racks), null, 2)}
                </pre>
                <button
                  onClick={() => {
                    const seq = getRackSequence(activeJsonPath.grid_points as any, racks);
                    navigator.clipboard.writeText(JSON.stringify(seq, null, 2));
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                  className="absolute top-2.5 right-2.5 px-3 py-1.5 bg-slate-800 text-slate-200 text-xs rounded-lg hover:bg-slate-700 transition-all border border-slate-700 flex items-center gap-1.5 font-medium"
                >
                  <Copy size={12} />
                  {copied ? 'Đã sao chép!' : 'Sao chép'}
                </button>
              </div>
            </div>

            {/* Modal footer */}
            <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => { setShowJsonModal(false); setActiveJsonPath(null); }}
                className="px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-all shadow-sm"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
        </div>
      </div>
    </div>
  );
}

function getRackSequence(gridPoints: { col: string; row: number }[], racks: RackWithPosition[]) {
  const sequence: { step: number; col: string; row: number; rack_id: string; rack_name: string }[] = [];
  let step = 1;

  for (const pt of gridPoints || []) {
    // Find if there is a rack occupying this cell
    let foundRack = racks.find((r) => {
      if (!r.grid_col || !r.grid_row) return false;
      const colIdx = GRID_COLS.indexOf(r.grid_col);
      const ptColIdx = GRID_COLS.indexOf(pt.col);
      const rowStart = r.grid_row;
      const rowEnd = r.grid_row + (r.grid_row_span || 1) - 1;
      const colStartIdx = colIdx;
      const colEndIdx = colIdx + (r.grid_col_span || 1) - 1;

      return (
        ptColIdx >= colStartIdx &&
        ptColIdx <= colEndIdx &&
        pt.row >= rowStart &&
        pt.row <= rowEnd
      );
    });

    // If not occupied, check adjacent cells (distance of 1 cell orthogonally/diagonally)
    if (!foundRack) {
      foundRack = racks.find((r) => {
        if (!r.grid_col || !r.grid_row) return false;
        const colIdx = GRID_COLS.indexOf(r.grid_col);
        const ptColIdx = GRID_COLS.indexOf(pt.col);
        const rowStart = r.grid_row;
        const rowEnd = r.grid_row + (r.grid_row_span || 1) - 1;
        const colStartIdx = colIdx;
        const colEndIdx = colIdx + (r.grid_col_span || 1) - 1;

        // Check if any cell of the rack is adjacent to pt
        for (let c = colStartIdx; c <= colEndIdx; c++) {
          for (let rNum = rowStart; rNum <= rowEnd; rNum++) {
            const distCol = Math.abs(c - ptColIdx);
            const distRow = Math.abs(rNum - pt.row);
            if (distCol <= 1 && distRow <= 1) {
              return true;
            }
          }
        }
        return false;
      });
    }

    if (foundRack) {
      // Avoid adding the same rack consecutively
      const lastAdded = sequence[sequence.length - 1];
      if (!lastAdded || lastAdded.rack_id !== foundRack.id) {
        sequence.push({
          step: step++,
          col: pt.col,
          row: pt.row,
          rack_id: foundRack.id,
          rack_name: foundRack.name,
        });
      }
    }
  }
  return sequence;
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 rounded-lg p-2 text-center">
      <div className="text-[10px] text-gray-500">{label}</div>
      <div className="text-sm font-bold text-gray-900">{value}</div>
    </div>
  );
}

function SummaryCard({ label, value, color }: { label: string; value: number; color: string }) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-700', green: 'bg-green-50 text-green-700',
    amber: 'bg-amber-50 text-amber-700', red: 'bg-red-50 text-red-700',
  };
  return (
    <div className={`rounded-lg p-3 text-center ${colors[color]}`}>
      <div className="text-xl font-bold">{value}</div>
      <div className="text-[10px] mt-0.5">{label}</div>
    </div>
  );
}
