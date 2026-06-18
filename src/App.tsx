import { useState } from 'react';
import RackManager from './components/RackManager';
import TrolleyManager from './components/TrolleyManager';
import WarehouseMapManager from './components/WarehouseMapManager';
import { Warehouse, ShoppingCart, Package, Map } from 'lucide-react';

type Tab = 'racks' | 'trolleys' | 'map';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('racks');

  return (
    <div className={`${activeTab === 'map' ? 'h-screen flex flex-col' : 'min-h-screen'} bg-gray-100`}>
      {/* Sidebar / Header */}
      <div className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="bg-blue-600 text-white p-2 rounded-lg">
                <Warehouse size={22} />
              </div>
              <div>
                <h1 className="text-lg font-bold text-gray-900">WMS</h1>
                <p className="text-xs text-gray-500 -mt-0.5">Quản lý kho hàng</p>
              </div>
            </div>
            <nav className="flex gap-1">
              <button
                onClick={() => setActiveTab('racks')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                  activeTab === 'racks'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                }`}
              >
                <Package size={16} />
                Kệ hàng
              </button>
              <button
                onClick={() => setActiveTab('trolleys')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                  activeTab === 'trolleys'
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                }`}
              >
                <ShoppingCart size={16} />
                Xe đẩy
              </button>
              <button
                onClick={() => setActiveTab('map')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                  activeTab === 'map'
                    ? 'bg-indigo-600 text-white shadow-md'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                }`}
              >
                <Map size={16} />
                Bản đồ kho
              </button>
            </nav>
          </div>
        </div>
      </div>

      {/* Main Content */}
      {activeTab === 'map' ? (
        <main className="flex-1 overflow-hidden">
          <WarehouseMapManager />
        </main>
      ) : (
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {activeTab === 'racks' ? <RackManager /> : <TrolleyManager />}
        </main>
      )}
    </div>
  );
}
