import React, { useEffect, useRef } from 'react';
import { User } from 'lucide-react';
import { TABS } from '../constants';
import type { TabType } from '../constants';

interface NavigationTabsProps {
  activeTab: TabType;
  setActiveTab: (tab: TabType) => void;
}

export const NavigationTabs: React.FC<NavigationTabsProps> = ({ activeTab, setActiveTab }) => {
  const tabsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const tabs = tabsRef.current;
    const active = tabs?.querySelector<HTMLButtonElement>('.tab.active');
    const revealActiveTab = () => {
      if (!tabs || !active) return;
      const container = tabs.getBoundingClientRect();
      const button = active.getBoundingClientRect();
      if (button.left < container.left) tabs.scrollLeft += button.left - container.left;
      else if (button.right > container.right) {
        tabs.scrollLeft += button.right - container.right;
      }
    };
    revealActiveTab();
    window.addEventListener('resize', revealActiveTab);
    return () => window.removeEventListener('resize', revealActiveTab);
  }, [activeTab]);

  return (
    <div className="tabs" ref={tabsRef}>
      <button className={`tab ${activeTab === TABS.EXPIRING ? 'active' : ''}`} onClick={() => setActiveTab(TABS.EXPIRING)}>
        Expiring Soon
      </button>
      <button className={`tab ${activeTab === TABS.CATEGORY ? 'active' : ''}`} onClick={() => setActiveTab(TABS.CATEGORY)}>
        By Category
      </button>
      <button className={`tab ${activeTab === TABS.CARDS ? 'active' : ''}`} onClick={() => setActiveTab(TABS.CARDS)}>
        By Card
      </button>
      <button className={`tab ${activeTab === TABS.TRANSFERS ? 'active' : ''}`} onClick={() => setActiveTab(TABS.TRANSFERS)}>
        Transfer Partners
      </button>
      <button 
        className={`tab ${activeTab === TABS.PROFILE ? 'active' : ''}`} 
        onClick={() => setActiveTab(TABS.PROFILE)}
        style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px' }}
      >
        <User size={18} />
        My Wallet
      </button>
    </div>
  );
};
