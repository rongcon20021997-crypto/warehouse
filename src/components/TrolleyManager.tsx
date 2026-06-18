import { useState, useEffect } from 'react';
import { supabase, type Trolley, type TrolleyBin } from '../lib/supabase';
import Trolley3D from './Trolley3D';
import { Plus, Trash2, Save, Edit3, X, Layers, Package, ShoppingCart } from 'lucide-react';

export default function TrolleyManager() {
  const [trolleys, setTrolleys] = useState<Trolley[]>([]);
  const [trolleyBins, setTrolleyBins] = useState<TrolleyBin[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingTrolley, setEditingTrolley] = useState<Trolley | null>(null);
  const [selectedTrolley, setSelectedTrolley] = useState<Trolley | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    level_count: 3,
    bin_count: 4,
  });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    fetchTrolleys();
  }, []);

  useEffect(() => {
    if (selectedTrolley) {
      fetchTrolleyBins(selectedTrolley.id);
    } else {
      setTrolleyBins([]);
    }
  }, [selectedTrolley]);

  async function fetchTrolleys() {
    setLoading(true);
    const { data, error } = await supabase
      .from('trolleys')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) {
      setError('Lỗi tải danh sách xe đẩy: ' + error.message);
    } else {
      setTrolleys(data || []);
    }
    setLoading(false);
  }

  async function fetchTrolleyBins(trolleyId: string) {
    const { data, error } = await supabase
      .from('trolley_bins')
      .select('*')
      .eq('trolley_id', trolleyId)
      .order('level_number', { ascending: true })
      .order('bin_number', { ascending: true });
    if (error) {
      setError('Lỗi tải rổ: ' + error.message);
    } else {
      setTrolleyBins(data || []);
    }
  }

  function handleNew() {
    setEditingTrolley(null);
    setFormData({ name: '', description: '', level_count: 3, bin_count: 4 });
    setShowForm(true);
    setError(null);
    setSuccess(null);
  }

  function handleEdit(trolley: Trolley) {
    setEditingTrolley(trolley);
    setFormData({
      name: trolley.name,
      description: trolley.description || '',
      level_count: trolley.level_count,
      bin_count: trolley.bin_count,
    });
    setShowForm(true);
    setError(null);
    setSuccess(null);
  }

  async function handleSave() {
    setError(null);
    setSuccess(null);
    if (!formData.name.trim()) {
      setError('Vui lòng nhập tên xe đẩy');
      return;
    }
    if (formData.level_count < 1 || formData.bin_count < 1) {
      setError('Số lượng phải >= 1');
      return;
    }

    if (editingTrolley) {
      const dimsChanged =
        editingTrolley.level_count !== formData.level_count ||
        editingTrolley.bin_count !== formData.bin_count;

      const { error: updateError } = await supabase
        .from('trolleys')
        .update({
          name: formData.name,
          description: formData.description,
          level_count: formData.level_count,
          bin_count: formData.bin_count,
        })
        .eq('id', editingTrolley.id);

      if (updateError) {
        setError('Lỗi cập nhật: ' + updateError.message);
        return;
      }

      if (dimsChanged) {
        await supabase.from('trolley_bins').delete().eq('trolley_id', editingTrolley.id);
        const newBins = [];
        for (let l = 1; l <= formData.level_count; l++) {
          for (let b = 1; b <= formData.bin_count; b++) {
            newBins.push({
              trolley_id: editingTrolley.id,
              level_number: l,
              bin_number: b,
              label: `T${l}-R${b}`,
              occupied: false,
            });
          }
        }
        await supabase.from('trolley_bins').insert(newBins);
      }

      setSuccess('Cập nhật xe đẩy thành công!');
      setShowForm(false);
      setEditingTrolley(null);
      fetchTrolleys();
      if (selectedTrolley?.id === editingTrolley.id) {
        setSelectedTrolley({ ...selectedTrolley, ...formData });
      }
    } else {
      const { data: newTrolley, error: insertError } = await supabase
        .from('trolleys')
        .insert({
          name: formData.name,
          description: formData.description,
          level_count: formData.level_count,
          bin_count: formData.bin_count,
        })
        .select()
        .single();

      if (insertError || !newTrolley) {
        setError('Lỗi tạo xe đẩy: ' + (insertError?.message || 'Unknown error'));
        return;
      }

      const newBins = [];
      for (let l = 1; l <= formData.level_count; l++) {
        for (let b = 1; b <= formData.bin_count; b++) {
          newBins.push({
            trolley_id: newTrolley.id,
            level_number: l,
            bin_number: b,
            label: `T${l}-R${b}`,
            occupied: false,
          });
        }
      }
      await supabase.from('trolley_bins').insert(newBins);

      setSuccess('Tạo xe đẩy mới thành công!');
      setShowForm(false);
      setFormData({ name: '', description: '', level_count: 3, bin_count: 4 });
      fetchTrolleys();
      setSelectedTrolley(newTrolley);
    }
  }

  async function handleDelete(trolley: Trolley) {
    if (!confirm(`Bạn có chắc muốn xóa xe đẩy "${trolley.name}"?`)) return;
    const { error } = await supabase.from('trolleys').delete().eq('id', trolley.id);
    if (error) {
      setError('Lỗi xóa xe đẩy: ' + error.message);
    } else {
      setSuccess('Đã xóa xe đẩy!');
      if (selectedTrolley?.id === trolley.id) setSelectedTrolley(null);
      fetchTrolleys();
    }
  }

  async function handleBinClick(level: number, bin: number) {
    if (!selectedTrolley) return;
    const binData = trolleyBins.find(
      (b) => b.level_number === level && b.bin_number === bin
    );
    if (!binData) return;

    const newOccupied = !binData.occupied;
    const { error } = await supabase
      .from('trolley_bins')
      .update({ occupied: newOccupied })
      .eq('id', binData.id);

    if (error) {
      setError('Lỗi cập nhật rổ: ' + error.message);
    } else {
      setTrolleyBins((prev) =>
        prev.map((b) => (b.id === binData.id ? { ...b, occupied: newOccupied } : b))
      );
    }
  }

  const occupiedBins = new Set(
    trolleyBins.filter((b) => b.occupied).map((b) => `${b.level_number - 1}-${b.bin_number - 1}`)
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Quản Lý Xe Đẩy Hàng</h1>
          <p className="text-sm text-gray-500 mt-1">Khai báo và quản lý xe đẩy hàng trong kho</p>
        </div>
        <button
          onClick={handleNew}
          className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors font-medium"
        >
          <Plus size={18} />
          Thêm xe đẩy mới
        </button>
      </div>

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

      {showForm && (
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">
              {editingTrolley ? 'Chỉnh sửa xe đẩy' : 'Tạo xe đẩy mới'}
            </h2>
            <button onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-600">
              <X size={20} />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Tên xe đẩy</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                placeholder="VD: Xe đẩy 1"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Mô tả</label>
              <input
                type="text"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                placeholder="VD: Xe đẩy hàng đi giao"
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
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <span className="flex items-center gap-1">
                  <Package size={14} />
                  Số rổ mỗi tầng
                </span>
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={formData.bin_count}
                onChange={(e) => setFormData({ ...formData, bin_count: Math.max(1, parseInt(e.target.value) || 1) })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              />
            </div>
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">Xem trước 3D</label>
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <Trolley3D levels={formData.level_count} bins={formData.bin_count} height={320} />
            </div>
            <p className="text-xs text-gray-500 mt-2 text-center">Kéo để xoay, lăn chuột để zoom</p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleSave}
              className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors font-medium"
            >
              <Save size={18} />
              {editingTrolley ? 'Cập nhật' : 'Tạo xe đẩy'}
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
              <h3 className="font-semibold text-gray-900">Danh sách xe đẩy</h3>
            </div>
            {loading ? (
              <div className="p-8 text-center text-gray-500">Đang tải...</div>
            ) : trolleys.length === 0 ? (
              <div className="p-8 text-center text-gray-500">
                <ShoppingCart size={40} className="mx-auto mb-3 text-gray-300" />
                Chưa có xe đẩy nào. Hãy tạo xe đẩy mới!
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {trolleys.map((trolley) => (
                  <div
                    key={trolley.id}
                    className={`px-4 py-3 cursor-pointer transition-colors flex items-center justify-between group ${
                      selectedTrolley?.id === trolley.id ? 'bg-emerald-50' : 'hover:bg-gray-50'
                    }`}
                    onClick={() => setSelectedTrolley(trolley)}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-gray-900 truncate">{trolley.name}</div>
                      <div className="text-sm text-gray-500 mt-0.5">
                        {trolley.level_count} tầng × {trolley.bin_count} rổ
                      </div>
                      {trolley.description && (
                        <div className="text-xs text-gray-400 mt-0.5 truncate">{trolley.description}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEdit(trolley);
                        }}
                        className="p-1.5 text-gray-500 hover:text-emerald-600 hover:bg-emerald-50 rounded"
                      >
                        <Edit3 size={15} />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(trolley);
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

        <div className="lg:col-span-2">
          {selectedTrolley ? (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-100 bg-gray-50 flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-gray-900">{selectedTrolley.name}</h3>
                  <p className="text-sm text-gray-500">
                    {selectedTrolley.level_count} tầng × {selectedTrolley.bin_count} rổ
                    {' — '}
                    {trolleyBins.filter((b) => b.occupied).length}/{trolleyBins.length} rổ đã sử dụng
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
              <Trolley3D
                levels={selectedTrolley.level_count}
                bins={selectedTrolley.bin_count}
                occupiedBins={occupiedBins}
                onBinClick={handleBinClick}
                height={500}
              />
              <p className="text-xs text-gray-500 py-2 text-center">Bấm vào rổ để đánh dấu sử dụng/trống</p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm h-full min-h-[400px] flex items-center justify-center">
              <div className="text-center text-gray-400">
                <ShoppingCart size={60} className="mx-auto mb-4" />
                <p className="text-lg font-medium text-gray-500">Chọn một xe đẩy để xem mô hình 3D</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
