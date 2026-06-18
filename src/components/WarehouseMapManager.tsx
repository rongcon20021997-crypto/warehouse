import { useState, useEffect, useMemo } from 'react';
import { supabase, type RackWithPosition, type WarehousePath } from '../lib/supabase';
import WarehouseMap3D, { GRID_COLS, GRID_ROWS } from './WarehouseMap3D';
import {
  Map as MapIcon, Plus, Trash2, Save, X, Route, Package, ChevronRight, Info, Palette, Grid3X3,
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

  // Place mode
  const [placeRackId, setPlaceRackId] = useState('');
  const [placeCol, setPlaceCol] = useState('A');
  const [placeRow, setPlaceRow] = useState(1);
  const [placeColSpan, setPlaceColSpan] = useState(1);
  const [placeRowSpan, setPlaceRowSpan] = useState(2);

  // Path drawing
  const [pathName, setPathName] = useState('');
  const [pathColor, setPathColor] = useState('#3B82F6');
  const [pathPoints, setPathPoints] = useState<{ col: string; row: number }[]>([]);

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

  // Occupied cells map for collision hint
  const occupiedGridCells = useMemo(() => {
    const set = new Set<string>();
    for (const r of racks) {
      if (!r.grid_col || !r.grid_row) continue; // skip unplaced racks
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
  }, [racks]);

  async function handlePlaceRack() {
    if (!placeRackId) { setError('Chọn kệ cần đặt'); return; }
    setError(null);
    const { error } = await supabase.from('racks').update({
      grid_col: placeCol,
      grid_row: placeRow,
      grid_col_span: placeColSpan,
      grid_row_span: placeRowSpan,
    }).eq('id', placeRackId);
    if (error) { setError(error.message); return; }
    await fetchData();
    setSelectedRackId(placeRackId);
    setMode('view');
  }

  async function handleSavePath() {
    if (!pathName.trim()) { setError('Nhập tên đường đi'); return; }
    if (pathPoints.length < 2) { setError('Cần ít nhất 2 ô'); return; }
    setError(null);
    const { error } = await supabase.from('warehouse_paths').insert({
      name: pathName,
      color: pathColor,
      points: pathPoints.map((p) => ({ x: GRID_COLS.indexOf(p.col), y: p.row })),
      grid_points: pathPoints,
    });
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

  function handleSelectCell(col: string, row: number) {
    if (mode === 'place') {
      setPlaceCol(col);
      setPlaceRow(row);
    } else if (mode === 'path') {
      const key = `${col}${row}`;
      const exists = pathPoints.findIndex((p) => p.col === col && p.row === row);
      if (exists >= 0) {
        setPathPoints((prev) => prev.filter((_, i) => i !== exists));
      } else {
        setPathPoints((prev) => [...prev, { col, row }]);
      }
    }
  }

  // Highlight cells based on current mode
  const highlightCells = useMemo(() => {
    const cells: { col: string; row: number; color: string }[] = [];
    if (mode === 'place') {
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
  }, [mode, placeCol, placeRow, placeColSpan, placeRowSpan, pathPoints, pathColor, occupiedGridCells]);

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
            const labels: Record<Mode, string> = { view: 'Xem', place: 'Đặt kệ', path: 'Đường đi' };
            const colors: Record<Mode, string> = {
              view: 'bg-blue-600',
              place: 'bg-blue-600',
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
                onClick={() => { setMode(m); setError(null); }}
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
              racks={placedRacks}
              paths={paths}
              selectedRackId={selectedRackId}
              onSelectRack={setSelectedRackId}
              highlightCells={highlightCells}
              pathPoints={mode === 'path' ? pathPoints : undefined}
            />
          )}

          {/* Mode hint overlay */}
          {mode === 'place' && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-blue-600/90 text-white text-xs px-3 py-1.5 rounded-full shadow backdrop-blur-sm">
              Chọn ô trên bảng lưới bên phải rồi nhấn "Đặt kệ"
            </div>
          )}
          {mode === 'path' && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-emerald-600/90 text-white text-xs px-3 py-1.5 rounded-full shadow backdrop-blur-sm">
              Chọn các ô theo thứ tự trên bảng lưới bên phải để vẽ đường
            </div>
          )}

          {/* Legend */}
          <div className="absolute bottom-3 left-3 bg-white/90 backdrop-blur rounded-xl border border-gray-200 p-3 shadow text-xs space-y-1.5">
            <div className="font-semibold text-gray-700 mb-1">Chú thích</div>
            <div className="flex items-center gap-2"><span className="w-3 h-2.5 rounded bg-emerald-500 inline-block" /> Còn trống</div>
            <div className="flex items-center gap-2"><span className="w-3 h-2.5 rounded bg-amber-500 inline-block" /> Nửa đầy</div>
            <div className="flex items-center gap-2"><span className="w-3 h-2.5 rounded bg-red-500 inline-block" /> Gần đầy</div>
            <div className="flex items-center gap-2"><span className="w-3 h-2.5 rounded bg-blue-600 inline-block" /> Đang chọn</div>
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
                  <div className="px-4 py-3 bg-blue-50 border-b border-blue-100">
                    <div className="font-semibold text-blue-900">{selectedRack.name}</div>
                    <div className="text-xs text-blue-500 mt-0.5">
                      Ô {selectedRack.grid_col}{selectedRack.grid_row}
                      {selectedRack.grid_col_span > 1 || selectedRack.grid_row_span > 1
                        ? ` · ${selectedRack.grid_col_span}×${selectedRack.grid_row_span} ô`
                        : ''}
                    </div>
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
                      onClick={() => { setMode('place'); setPlaceRackId(selectedRack.id); setPlaceCol(selectedRack.grid_col || 'A'); setPlaceRow(selectedRack.grid_row || 1); setPlaceColSpan(selectedRack.grid_col_span || 1); setPlaceRowSpan(selectedRack.grid_row_span || 2); }}
                      className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-blue-50 border border-blue-200 text-blue-700 rounded-lg text-sm hover:bg-blue-100 transition-colors"
                    >
                      <Grid3X3 size={14} /> Đổi vị trí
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
                          <div key={r.id} className="text-xs text-amber-600 flex items-center gap-1 mt-0.5">
                            <ChevronRight size={10} /> {r.name}
                          </div>
                        ))}
                        <button onClick={() => setMode('place')} className="mt-1.5 text-xs text-amber-700 font-medium underline">
                          Đặt vị trí ngay
                        </button>
                      </div>
                    )}
                    <div>
                      <div className="text-xs font-semibold text-gray-600 mb-1.5">Danh sách kệ</div>
                      <div className="space-y-0.5">
                        {racks.map((r) => (
                          <button
                            key={r.id}
                            onClick={() => setSelectedRackId(r.id)}
                            className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-gray-50 text-left transition-colors"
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
                  <Grid3X3 size={16} className="text-blue-600" /> Đặt vị trí kệ
                </div>
                <p className="text-xs text-gray-500 mt-0.5">Chọn kệ, sau đó bấm vào ô trên lưới</p>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">Kệ cần đặt</label>
                  <select
                    value={placeRackId}
                    onChange={(e) => setPlaceRackId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="">-- Chọn kệ --</option>
                    {racks.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Chiều rộng (ô cột)</label>
                    <input type="number" min={1} max={4} value={placeColSpan}
                      onChange={(e) => setPlaceColSpan(Math.max(1, Math.min(4, parseInt(e.target.value) || 1)))}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Chiều sâu (ô hàng)</label>
                    <input type="number" min={1} max={4} value={placeRowSpan}
                      onChange={(e) => setPlaceRowSpan(Math.max(1, Math.min(4, parseInt(e.target.value) || 1)))}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" />
                  </div>
                </div>

                {/* Grid selector */}
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1.5">
                    Ô đặt kệ:
                    <span className="ml-2 font-mono text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded">
                      {placeCol}{placeRow}
                    </span>
                  </label>
                  <GridSelector
                    cols={GRID_COLS}
                    rows={GRID_ROWS}
                    selectedCol={placeCol}
                    selectedRow={placeRow}
                    colSpan={placeColSpan}
                    rowSpan={placeRowSpan}
                    occupiedCells={occupiedGridCells}
                    excludeRackId={placeRackId}
                    racks={racks}
                    onSelect={(col, row) => { setPlaceCol(col); setPlaceRow(row); }}
                  />
                </div>

                <button
                  onClick={handlePlaceRack}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 text-white rounded-lg font-medium text-sm hover:bg-blue-700 transition-colors"
                >
                  <Save size={15} /> Đặt kệ vào ô {placeCol}{placeRow}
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
                <p className="text-xs text-gray-500 mt-0.5">Bấm các ô lưới theo thứ tự để tạo đường</p>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">Tên đường</label>
                  <input
                    type="text"
                    value={pathName}
                    onChange={(e) => setPathName(e.target.value)}
                    placeholder="VD: Đường nhập hàng"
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
                        className={`w-6 h-6 rounded-full border-2 transition-all ${pathColor === c ? 'border-gray-900 scale-125' : 'border-white shadow'}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                {/* Grid for path picking */}
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1.5">
                    Chọn ô ({pathPoints.length} điểm đã chọn)
                  </label>
                  <GridSelector
                    cols={GRID_COLS}
                    rows={GRID_ROWS}
                    pathPoints={pathPoints}
                    pathColor={pathColor}
                    onSelect={handleSelectCell}
                  />
                </div>

                {pathPoints.length > 0 && (
                  <div className="bg-gray-50 rounded-lg p-2.5">
                    <div className="text-xs font-medium text-gray-600 mb-1.5">Thứ tự điểm:</div>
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
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={handleSavePath}
                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors"
                  >
                    <Save size={14} /> Lưu đường
                  </button>
                  <button
                    onClick={() => { setPathPoints([]); setPathName(''); }}
                    className="px-3 py-2 border border-gray-300 text-gray-600 rounded-lg text-sm hover:bg-gray-50 transition-colors"
                  >
                    Xóa
                  </button>
                </div>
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
                        {(p.grid_points as { col: string; row: number }[]).length} ô
                      </span>
                    </div>
                    <button onClick={() => handleDeletePath(p.id)} className="p-1 text-gray-400 hover:text-red-500 rounded transition-colors">
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Grid selector component - reusable for both place and path mode
function GridSelector({
  cols, rows, selectedCol, selectedRow, colSpan = 1, rowSpan = 1,
  occupiedCells, excludeRackId, racks = [],
  pathPoints, pathColor,
  onSelect,
}: {
  cols: string[];
  rows: number[];
  selectedCol?: string;
  selectedRow?: number;
  colSpan?: number;
  rowSpan?: number;
  occupiedCells?: Set<string>;
  excludeRackId?: string;
  racks?: RackWithPosition[];
  pathPoints?: { col: string; row: number }[];
  pathColor?: string;
  onSelect: (col: string, row: number) => void;
}) {
  // Build an efficient lookup: cell -> rack name
  const cellToRack = useMemo(() => {
    const map: Record<string, string> = {};
    for (const r of racks) {
      if (!r.grid_col || !r.grid_row) continue;
      for (let ci = 0; ci < (r.grid_col_span || 1); ci++) {
        const colIdx = cols.indexOf(r.grid_col) + ci;
        if (colIdx < 0 || colIdx >= cols.length) continue;
        for (let ri = 0; ri < (r.grid_row_span || 1); ri++) {
          map[`${cols[colIdx]}${r.grid_row + ri}`] = r.id === excludeRackId ? '' : r.name;
        }
      }
    }
    return map;
  }, [racks, cols, excludeRackId]);

  // Build preview span cells for place mode
  const previewCells = useMemo(() => {
    if (!selectedCol || !selectedRow) return new Set<string>();
    const set = new Set<string>();
    for (let ci = 0; ci < colSpan; ci++) {
      const colIdx = cols.indexOf(selectedCol) + ci;
      if (colIdx >= 0 && colIdx < cols.length) {
        for (let ri = 0; ri < rowSpan; ri++) {
          set.add(`${cols[colIdx]}${selectedRow + ri}`);
        }
      }
    }
    return set;
  }, [selectedCol, selectedRow, colSpan, rowSpan, cols]);

  const pathSet = useMemo(() => {
    const map = new Map<string, number>();
    for (const [i, p] of (pathPoints || []).entries()) map.set(`${p.col}${p.row}`, i + 1);
    return map;
  }, [pathPoints]);

  return (
    <div className="overflow-x-auto">
      <table className="border-collapse text-[11px] select-none">
        <thead>
          <tr>
            <th className="w-5 h-5" />
            {cols.map((col) => (
              <th key={col} className="w-7 h-5 text-center font-bold text-gray-500">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row}>
              <td className="w-5 text-center font-bold text-gray-500 pr-1">{row}</td>
              {cols.map((col) => {
                const key = `${col}${row}`;
                const rackName = cellToRack[key];
                const hasRack = rackName !== undefined && rackName !== '';
                const isPreview = previewCells.has(key);
                const pathOrder = pathSet.get(key);
                const isPathPoint = pathOrder !== undefined;

                let bg = 'bg-white hover:bg-blue-50';
                let border = 'border-gray-200';
                let textColor = '';

                if (hasRack) {
                  bg = 'bg-slate-200 cursor-not-allowed';
                  border = 'border-slate-300';
                } else if (isPreview) {
                  bg = 'bg-blue-100';
                  border = 'border-blue-400';
                } else if (isPathPoint) {
                  bg = 'cursor-pointer';
                }

                return (
                  <td
                    key={col}
                    className={`w-7 h-7 border text-center font-medium cursor-pointer transition-colors ${bg} ${border} ${textColor}`}
                    style={isPathPoint ? { backgroundColor: `${pathColor}30`, borderColor: pathColor } : undefined}
                    title={hasRack ? rackName : key}
                    onClick={() => !hasRack && onSelect(col, row)}
                  >
                    {hasRack ? (
                      <span className="text-[8px] text-slate-500 leading-none block truncate px-0.5">{rackName.substring(0, 3)}</span>
                    ) : isPathPoint ? (
                      <span className="text-[9px] font-bold" style={{ color: pathColor }}>{pathOrder}</span>
                    ) : isPreview ? (
                      <span className="text-blue-500 text-[9px]">✓</span>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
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
