import { CATEGORY_LIST } from '../data/formats';
import type { FileCategory } from '../types/conversion';

interface CategoryTabsProps {
  activeCategory: FileCategory;
  onSelectCategory: (category: FileCategory) => void;
}

export function CategoryTabs({
  activeCategory,
  onSelectCategory,
}: CategoryTabsProps) {
  return (
    <div
      id="categories"
      className="categories"
      role="group"
      aria-label="File category"
    >
      {CATEGORY_LIST.map((category) => (
        <button
          key={category}
          type="button"
          aria-pressed={category === activeCategory}
          onClick={() => onSelectCategory(category)}
        >
          {category}
        </button>
      ))}
    </div>
  );
}
