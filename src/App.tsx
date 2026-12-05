import { ConversionWorkspace } from './components/ConversionWorkspace';
import { Features } from './components/Features';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { CATEGORIES } from './data/formats';
import { useConversionPreview } from './hooks/useConversionPreview';
import { useTheme } from './hooks/useTheme';
import { extOf } from './utils/file';

export function App() {
  const { theme, toggleTheme } = useTheme();
  const {
    activeCategory,
    queue,
    settings,
    progress,
    selectCategory,
    addFiles,
    updateItemFormat,
    removeItem,
    clearQueue,
    updateQuality,
    updatePreserveMetadata,
    runPreview,
  } = useConversionPreview();

  const firstItem = queue[0];
  const prismInput = firstItem
    ? extOf(firstItem.name)
    : CATEGORIES[activeCategory][0];
  const prismOutput = firstItem ? firstItem.out : CATEGORIES[activeCategory][1];

  return (
    <>
      <Header theme={theme} onToggleTheme={toggleTheme} />
      <main>
        <Hero inputFormat={prismInput} outputFormat={prismOutput} />
        <ConversionWorkspace
          activeCategory={activeCategory}
          queue={queue}
          settings={settings}
          progress={progress}
          onSelectCategory={selectCategory}
          onAddFiles={addFiles}
          onFormatChange={updateItemFormat}
          onRemoveItem={removeItem}
          onClearQueue={clearQueue}
          onQualityChange={updateQuality}
          onMetadataChange={updatePreserveMetadata}
          onRunPreview={runPreview}
        />
        <Features />
      </main>
      <Footer />
    </>
  );
}

export default App;
