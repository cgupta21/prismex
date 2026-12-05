import { ConversionWorkspace } from './components/ConversionWorkspace';
import { Features } from './components/Features';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { useConversionEngine } from './hooks/useConversionEngine';
import { useTheme } from './hooks/useTheme';

export function App() {
  const { theme, toggleTheme } = useTheme();
  const {
    activeCategory,
    queue,
    settings,
    progress,
    prismInput,
    prismOutput,
    completedCount,
    failedCount,
    selectCategory,
    addFiles,
    updateItemFormat,
    removeItem,
    clearQueue,
    updateQuality,
    updatePreserveMetadata,
    runConversion,
    retryFailed,
    downloadBatchZip,
  } = useConversionEngine();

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
          completedCount={completedCount}
          failedCount={failedCount}
          onSelectCategory={selectCategory}
          onAddFiles={(files) => {
            void addFiles(files);
          }}
          onFormatChange={updateItemFormat}
          onRemoveItem={removeItem}
          onClearQueue={clearQueue}
          onQualityChange={updateQuality}
          onMetadataChange={updatePreserveMetadata}
          onRunPreview={() => {
            void runConversion();
          }}
          onRetryFailed={() => {
            void retryFailed();
          }}
          onDownloadZip={() => {
            void downloadBatchZip();
          }}
        />
        <Features />
      </main>
      <Footer />
    </>
  );
}

export default App;
