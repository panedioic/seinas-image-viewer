import SettingsPanel, { type FolderSettings } from './SettingsPanel'

type Props = {
  settings: FolderSettings
  onSettingsChange: (newSettings: FolderSettings) => void
  onClose: () => void
}

export default function SettingsWindow({ settings, onSettingsChange, onClose }: Props) {
  return (
    <SettingsPanel
      settings={settings}
      onSettingsChange={onSettingsChange}
      onClose={onClose}
    />
  )
}
