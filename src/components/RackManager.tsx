import { useState, useEffect } from 'react';
import { supabase, type Rack, type RackCell } from '../lib/supabase';
import Rack3D from './Rack3D';
import { Plus, Trash2, Save, Edit3, X, Grid3X3, Layers, Package } from 'lucide-react';

export default function RackManager() {
  const [racks, setRacks] = useState<Rack[]>([]);
  const [rackCells, setRackCells] = useState<RackCell[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingRack, setEditingRack] = useState<Rack | null>(null);
  const [selectedRack, setSelectedRack] = useState<Rack | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    aisle_count: 3,
    level_count: 4,
    cell_count: 5,
  });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    fetchRacks();
  }, []);

  useEffect(() => {
    if (selectedRack) {
      fetchRackCells(selectedRack.id);
    } else {
      setRackCells([]);
    }
  }, [selectedRack]);

  async function fetchRacks() {
    setLoading(true);
    const { data, error } = await supabase
      .from('racks')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      setError('Lỗi tải danh sách kệ: ' + error.message);
    } else {
      setRacks(data || []);
    }
    setLoading(false);
  }

  async function fetchRackCells(rackId: string) {
    const { data, error } = await supabase
      .from('rack_cells')
      .select('*')
      .eq('rack_id', rackId)
      .order('aisle_number', { ascending: true })
      .order('level_number', { ascending: true })
      .order('cell_number', { ascending: true });
    if (error) {
      setError('Lỗi tải ô kệ: ' + error.message);
    } else {
      setRackCells(data || []);
    }
  }

  function handleNew() {
    setEditingRack(null);
    setFormData({ name: '', description: '', aisle_count: 3, level_count: 4, cell_count: 5 });
    setShowForm(true);
    setError(null);
    setSuccess(null);
  }

  function handleEdit(rack: Rack) {
    setEditingRack(rack);
    setFormData({
      name: rack.name,
      description: rack.description || '',
      aisle_count: rack.aisle_count,
      level_count: rack.level_count,
      cell_count: rack.cell_count,
    });
    setShowForm(true);
    setError(null);
    setSuccess(null);
  }

  async function handleSave() {
    setError(null);
    setSuccess(null);
    if (!formData.name.trim()) {
      setError('Vui lòng nhập tên kệ');
      return;
    }
    if (formData.aisle_count < 1 || formData.level_count < 1 || formData.cell_count < 1) {
      setError('Số lượng phải >= 1');
      return;
    }

    if (editingRack) {
      // Check if dimensions changed - if so, delete old cells and recreate
      const dimsChanged =
        editingRack.aisle_count !== formData.aisle_count ||
        editingRack.level_count !== formData.level_count ||
        editingRack.cell_count !== formData.cell_count;

      const { error: updateError } = await supabase
        .from('racks')
        .update({
          name: formData.name,
          description: formData.description,
          aisle_count: formData.aisle_count,
          level_count: formData.level_count,
          cell_count: formData.cell_count,
        })
        .eq('id', editingRack.id);

      if (updateError) {
        setError('Lỗi cập nhật: ' + updateError.message);
        return;
      }

      if (dimsChanged) {
        // Delete old cells
        await supabase.from('rack_cells').delete().eq('rack_id', editingRack.id);
        // Create new cells
        const newCells = [];
        for (let a = 1; a <= formData.aisle_count; a++) {
          for (let l = 1; l <= formData.level_count; l++) {
            for (let c = 1; c <= formData.cell_count; c++) {
              newCells.push({
                rack_id: editingRack.id,
                aisle_number: a,
                level_number: l,
                cell_number: c,
                label: `D${a}-T${l}-O${c}`,
                occupied: false,
              });
            }
          }
        }
        await supabase.from('rack_cells').insert(newCells);
      }

      setSuccess('Cập nhật kệ thành công!');
      setShowForm(false);
      setEditingRack(null);
      fetchRacks();
      if (selectedRack?.id === editingRack.id) {
        setSelectedRack({ ...selectedRack, ...formData });
      }
    } else {
      // Create new rack
      const { data: newRack, error: insertError } = await supabase
        .from('racks')
        .insert({
          name: formData.name,
          description: formData.description,
          aisle_count: formData.aisle_count,
          level_count: formData.level_count,
          cell_count: formData.cell_count,
        })
        .select()
        .single();

      if (insertError || !newRack) {
        setError('Lỗi tạo kệ: ' + (insertError?.message || 'Unknown error'));
        return;
      }

      // Create cells for the new rack
      const newCells = [];
      for (let a = 1; a <= formData.aisle_count; a++) {
        for (let l = 1; l <= formData.level_count; l++) {
          for (let c = 1; c <= formData.cell_count; c++) {
            newCells.push({
              rack_id: newRack.id,
              aisle_number: a,
              level_number: l,
              cell_number: c,
              label: `D${a}-T${l}-O${c}`,
              occupied: false,
            });
          }
        }
      }
      await supabase.from('rack_cells').insert(newCells);

      setSuccess('Tạo kệ mới thành công!');
      setShowForm(false);
      setFormData({ name: '', description: '', aisle_count: 3, level_count: 4, cell_count: 5 });
      fetchRacks();
      setSelectedRack(newRack);
    }
  }

  async function handleDelete(rack: Rack) {
    if (!confirm(`Bạn có chắc muốn xóa kệ "${rack.name}"?`)) return;
    const { error } = await supabase.from('racks').delete().eq('id', rack.id);
    if (error) {
      setError('Lỗi xóa kệ: ' + error.message);
    } else {
      setSuccess('Đã xóa kệ!');
      if (selectedRack?.id === rack.id) setSelectedRack(null);
      fetchRacks();
    }
  }

  async function handleCellClick(aisle: number, level: number, cell: number) {
    if (!selectedRack) return;
    const cellKey = `${aisle - 1}-${level - 1}-${cell - 1}`;
    const cellData = rackCells.find(
      (c) => c.aisle_number === aisle && c.level_number === level && c.cell_number === cell
    );
    if (!cellData) return;

    const newOccupied = !cellData.occupied;
    const { error } = await supabase
      .from('rack_cells')
      .update({ occupied: newOccupied })
      .eq('id', cellData.id);

    if (error) {
      setError('Lỗi cập nhật ô: ' + error.message);
    } else {
      setRackCells((prev) =>
        prev.map((c) => (c.id === cellData.id ? { ...c, occupied: newOccupied } : c))
      );
    }
  }

  const occupiedCells = new Set(
    rackCells.filter((c) => c.occupied).map((c) => `${c.aisle_number - 1}-${c.level_number - 1}-${c.cell_number - 1}`)
  );

  const previewAisleCount = editingRack ? formData.aisle_count : formData.aisle_count;
  const previewLevelCount = editingRack ? formData.level_count : formData.level_count;
  const previewCellCount = editingRack ? formData.cell_count : formData.cell_count;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Quản Lý Kệ Hàng Quần Áo</h1>
          <p className="text-sm text-gray-500 mt-1">Khai báo và quản lý vị trí kệ trong kho</p>
        </div>
        <button
          onClick={handleNew}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
        >
          <Plus size={18} />
          Thêm kệ mới
        </button>
      </div>

      {/* Alerts */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center gap-2">
          <X size={18} />
          {error}
        </div>
      )}
      {success && (
        <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-lg">
          {success}
        </div>
      )}

      {/* Form */}
      {showForm && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">
              {editingRack ? 'Chỉnh sửa kệ' : 'Tạo kệ mới'}
            </h2>
            <button onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-600">
              <X size={20} />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tên kệ</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                placeholder="VD: Kệ A1"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Mô tả</label>
              <input
                type="text"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                placeholder="VD: Kệ để quần áo nam"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <span className="flex items-center gap-1">
                  <Grid3X3 size={14} />
                  Số dãy
                </span>
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={formData.aisle_count}
                onChange={(e) => setFormData({ ...formData, aisle_count: Math.max(1, parseInt(e.target.value) || 1) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <span className="flex items-center gap-1">
                  <Layers size={14} />
                  Số tầng
                </span>
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={formData.level_count}
                onChange={(e) => setFormData({ ...formData, level_count: Math.max(1, parseInt(e.target.value) || 1) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <span className="flex items-center gap-1">
                  <Package size={14} />
                  Số ô mỗi tầng
                </span>
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={formData.cell_count}
                onChange={(e) => setFormData({ ...formData, cell_count: Math.max(1, parseInt(e.target.value) || 1) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
              />
            </div>
          </div>

          {/* 3D Preview */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">Xem trước 3D</label>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <Rack3D aisles={previewAisleCount} levels={previewLevelCount} cells={previewCellCount} height={320} />
            </div>
            <p className="text-xs text-gray-500 mt-2 text-center">Kéo để xoay, lăn chuột để zoom</p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleSave}
              className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium"
            >
              <Save size={18} />
              {editingRack ? 'Cập nhật' : 'Tạo kệ'}
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="px-5 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {/* Rack List */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
              <h3 className="font-semibold text-gray-900">Danh sách kệ</h3>
            </div>
            {loading ? (
              <div className="p-8 text-center text-gray-500">Đang tải...</div>
            ) : racks.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                <Package size={40} className="mx-auto mb-3 text-gray-300" />
                Chưa có kệ nào. Hãy tạo kệ mới!
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {racks.map((rack) => (
                  <div
                    key={rack.id}
                    className={`px-4 py-3 cursor-pointer transition-colors flex items-center justify-between group ${
                      selectedRack?.id === rack.id ? 'bg-blue-50' : 'hover:bg-gray-50'
                    }`}
                    onClick={() => setSelectedRack(rack)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-gray-900 truncate">{rack.name}</div>
                      <div className="text-sm text-gray-500 mt-0.5">
                        {rack.aisle_count} dãy × {rack.level_count} tầng × {rack.cell_count} ô
                      </div>
                      {rack.description && (
                        <div className="text-xs text-gray-400 mt-0.5 truncate">{rack.description}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEdit(rack);
                        }}
                        className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(rack);
                        }}
                        className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 3D View */}
        <div className="lg:col-span-2">
          {selectedRack ? (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-gray-900">{selectedRack.name}</h3>
                  <p className="text-sm text-gray-500">
                    {selectedRack.aisle_count} dãy × {selectedRack.level_count} tầng × {selectedRack.cell_count} ô
                    {' — '}
                    {rackCells.filter((c) => c.occupied).length}/{rackCells.length} ô đã sử dụng
                  </p>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded bg-red-500 inline-block"></span>
                    Đã sử dụng
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="w-3 h-3 rounded bg-gray-300 inline-block"></span>
                    Trống
                  </span>
                </div>
              </div>
              <Rack3D
                aisles={selectedRack.aisle_count}
                levels={selectedRack.level_count}
                cells={selectedRack.cell_count}
                occupiedCells={occupiedCells}
                onCellClick={handleCellClick}
                height={500}
              />
              <p className="text-xs text-gray-500 py-2 text-center">Bấm vào ô để đánh dấu sử dụng/trống</p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm h-full min-h-[400px] flex items-center justify-center">
              <div className="text-center text-gray-400">
                <Grid3X3 size={60} className="mx-auto mb-4" />
                <p className="text-lg font-medium text-gray-500">Chọn một kệ để xem mô hình 3D</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
