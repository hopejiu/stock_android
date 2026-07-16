import { FluentProvider, webLightTheme } from "@fluentui/react-components";
import { MainPage } from "./MainPage";

export function App() {
  return (
    <FluentProvider theme={webLightTheme}>
      <MainPage />
    </FluentProvider>
  );
}
