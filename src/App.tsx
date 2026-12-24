import { useEffect } from 'react';
import { Redirect, Route, Router, Switch } from 'wouter';
import { useHashLocation } from 'wouter/use-hash-location';
import { Toaster } from 'sonner';
import { AppLayout } from '@/components/layout/AppLayout';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { Spinner } from '@/components/Spinner';
import { Button } from '@/components/ui/button';
import { useCoordinar } from '@/hooks/entrenos';
import { usePasarComido } from '@/hooks/comido';
import { usePlan } from '@/hooks/plan';
import { onCambioExterno } from '@/lib/localApi';
import { invalidate } from '@/lib/liveStore';
import AjustesPage from '@/pages/ajustes';
import ConfiguracionPage from '@/pages/configuracion';
import ConsultaPage from '@/pages/consulta';
import DatosPage from '@/pages/datos';
import DiaryPage from '@/pages/diary';
import EntrenosPage from '@/pages/entrenos';
import ImportPage from '@/pages/import';
import ItemsPage from '@/pages/items';
import MealsPage from '@/pages/meals';
import ObjetivoPage from '@/pages/objetivo';
import PlanPage from '@/pages/plan';
import PreguntarPage from '@/pages/preguntar';
import ProgressPage from '@/pages/progress';
import TaperPage from '@/pages/taper';

// Rutas con #: GitHub Pages solo sirve archivos, así que recargar en cualquier pantalla funciona.

function Pantallas() {
  const [location] = useHashLocation();
  const { plan, error } = usePlan();
  useCoordinar(plan);
  usePasarComido();
  useEffect(() => {
    onCambioExterno(() => invalidate(() => true));
  }, []);

  if (error && !plan) {
    return (
      <div className="mx-auto mt-16 max-w-sm p-6 text-center">
        <p role="alert" className="font-medium">{error.message}</p>
        <Button className="mt-4" onClick={() => window.location.reload()}>Recargar</Button>
      </div>
    );
  }
  if (!plan) return <Spinner className="fixed inset-0" />;
  if (!plan.perfil) {
    return (
      <Switch>
        <Route path="/import"><main className="mx-auto max-w-xl p-4"><ImportPage /></main></Route>
        <Route><ConfiguracionPage plan={plan} /></Route>
      </Switch>
    );
  }
  return (
    <AppLayout>
      <ErrorBoundary resetKey={location}>
        <Switch>
          <Route path="/" component={ConsultaPage} />
          <Route path="/objetivo" component={ObjetivoPage} />
          <Route path="/datos" component={DatosPage} />
          <Route path="/plan" component={PlanPage} />
          <Route path="/diary" component={DiaryPage} />
          <Route path="/stats" component={ProgressPage} />
          <Route path="/meals" component={MealsPage} />
          <Route path="/food" component={ItemsPage} />
          <Route path="/taper" component={TaperPage} />
          <Route path="/entrenos" component={EntrenosPage} />
          <Route path="/preguntar" component={PreguntarPage} />
          <Route path="/ajustes" component={AjustesPage} />
          <Route path="/import" component={ImportPage} />
          <Route><Redirect to="/" replace /></Route>
        </Switch>
      </ErrorBoundary>
    </AppLayout>
  );
}

export default function App() {
  return (
    <Router hook={useHashLocation}>
      <ErrorBoundary><Pantallas /></ErrorBoundary>
      <Toaster position="top-center" richColors closeButton={false} visibleToasts={3} offset={16} />
    </Router>
  );
}
