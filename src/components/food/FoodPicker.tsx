import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Globe, ListPlus, Loader2, Plus, ScanLine, Search, Star, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { AmountInput, parseAmount } from '@/components/AmountInput';
import { aTexto } from '@/components/plan/campos';
import { MacroPills } from '@/components/diary/MacroPills';
import { saveFood, searchFoods, textoOrigen, type FoodDraft } from '@/data/foods';
import { conGenericos, genericoDe } from '@/data/genericos';
import { lookupBarcode, offToDraft, searchProducts, type OffProduct } from '@/data/openFoodFacts';
import type { RecentFood } from '@/data/recentFoods';
import type { FoodItem, Meal, MealType, Nutriente } from '@/data/types';
import { useFoods, useMeals, useRecentFoods } from '@/hooks/data';
import { useFavoritos } from '@/hooks/plan';
import { useDiaryActions } from '@/hooks/useDiaryActions';
import { formatPrice } from '@/lib/currency';
import type { DayKey } from '@/lib/dates';
import { mealLabel, useI18n } from '@/lib/i18n';
import { cifra, costFor, nutritionFor } from '@/lib/nutrition';
import { background } from '@/lib/notify';
import { round } from '@/lib/format';
import { nombresDe } from '@/reconocer/borrador';
import { leerFrase, pareceFrase } from '@/reconocer/frase';
import { cn } from '@/lib/utils';
import { AvisoAlergia } from './AvisoAlergia';
import { BarcodeScanner } from './BarcodeScanner';
import { Describir } from './Describir';
import { FoodForm } from './FoodForm';

type PickerTarget =
  | { kind: 'diary'; day: DayKey; mealType: MealType }
  | { kind: 'select'; title: string; onSelect: (food: FoodItem, grams: number) => void };

type Step =
  | { name: 'browse' }
  | { name: 'scan' }
  | { name: 'describir'; frase: string }
  | { name: 'amount'; food: FoodItem }
  | { name: 'create'; prefill?: Partial<FoodDraft> };

type Tab = 'recent' | 'favoritos' | 'meals' | 'all';

const finePointer = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches;

export function FoodPicker({
  target, initialMode = 'search', onClose,
}: {
  target: PickerTarget;
  initialMode?: 'search' | 'scan';
  onClose: () => void;
}) {
  const { lang, t } = useI18n();
  const [step, setStep] = useState<Step>(initialMode === 'scan' ? { name: 'scan' } : { name: 'browse' });
  const [query, setQuery] = useState('');
  const actions = useDiaryActions();
  const { recent } = useRecentFoods();
  const { foods } = useFoods();

  const title = target.kind === 'diary' ? t('prevMeals.title', { meal: mealLabel(target.mealType, lang) }) : target.title;
  const lastAmount = (food: FoodItem) => recent.find((r) => r.food.barcode === food.barcode)?.lastAmount;

  const usos = (codigo: string) => recent.find((r) => r.food.barcode === codigo)?.uses ?? 0;
  /** Un genérico pasa a ser un alimento tuyo la primera vez que lo usas. */
  const asegurar = (food: FoodItem) => {
    if (!foods.some((f) => f.barcode === food.barcode)) background(saveFood(food).saved, t('foodForm.saveError'));
  };

  const commit = (food: FoodItem, grams: number, keepOpen = false) => {
    asegurar(food);
    if (target.kind === 'diary') actions.addFood(target.day, target.mealType, food, grams);
    else target.onSelect(food, grams);
    if (keepOpen) {
      setStep({ name: 'browse' });
      setQuery('');
    } else onClose();
  };

  const onBarcode = async (code: string) => {
    const known = foods.find((f) => f.barcode === code);
    if (known) return setStep({ name: 'amount', food: known });
    const loading = toast.loading(t('picker.lookingUp'));
    try {
      const product = await lookupBarcode(code);
      toast.dismiss(loading);
      if (product) {
        toast.info(t('picker.newProductInfo'));
        setStep({ name: 'create', prefill: offToDraft(product) });
      } else {
        toast.info(t('picker.unknownProductInfo'));
        setStep({ name: 'create', prefill: { barcode: code, source: 'manual' } });
      }
    } catch {
      toast.dismiss(loading);
      toast.error(t('picker.offError'));
      setStep({ name: 'create', prefill: { barcode: code, source: 'manual' } });
    }
  };

  const openProduct = (p: OffProduct) => {
    const known = foods.find((f) => f.barcode === p.barcode);
    setStep(known ? { name: 'amount', food: known } : { name: 'create', prefill: offToDraft(p) });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[92dvh] flex-col gap-3 sm:h-[80vh] sm:max-w-xl" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader className="flex-row items-center gap-2 space-y-0 pr-8 text-left">
          {step.name !== 'browse' && (
            <Button variant="ghost" size="icon" className="-ml-2 h-9 w-9" onClick={() => setStep({ name: 'browse' })} aria-label={t('common.back')}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
          )}
          <DialogTitle className="text-xl">
            {step.name === 'create' ? t('picker.titleNew') : step.name === 'scan' ? t('picker.titleScan') : step.name === 'describir' ? 'Varios alimentos' : title}
          </DialogTitle>
          <DialogDescription className="sr-only">{t('picker.desc')}</DialogDescription>
        </DialogHeader>

        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          {step.name === 'browse' && (
            <Browse
              target={target}
              query={query}
              setQuery={setQuery}
              recent={recent}
              foods={foods}
              onPick={(food) => setStep({ name: 'amount', food })}
              onQuickAdd={(r) => commit(r.food, r.lastAmount ?? r.food.servingSize, true)}
              onProduct={openProduct}
              onMeal={(meal) => {
                if (target.kind !== 'diary') return;
                actions.addMeal(target.day, target.mealType, meal);
                onClose();
              }}
              onDescribir={(frase) => setStep({ name: 'describir', frase })}
              onScan={() => setStep({ name: 'scan' })}
              onCreate={() => setStep({ name: 'create', prefill: { name: query.trim() } })}
            />
          )}
          {step.name === 'describir' && (
            <Describir
              inicial={step.frase}
              foods={foods}
              usos={usos}
              onAdd={(items) => {
                [...new Map(items.map((i) => [i.food.barcode, i.food])).values()].forEach(asegurar);
                if (target.kind === 'diary') actions.addFoods(target.day, target.mealType, items);
                else items.forEach(({ food, grams }) => target.onSelect(food, grams));
                onClose();
              }}
            />
          )}
          {step.name === 'scan' && <BarcodeScanner onDetected={onBarcode} onCancel={() => setStep({ name: 'browse' })} />}
          {step.name === 'create' && (
            <FoodForm
              prefill={step.prefill}
              submitLabel={t('picker.saveContinue')}
              onSaved={(food) => setStep({ name: 'amount', food })}
              onCancel={() => setStep({ name: 'browse' })}
            />
          )}
          {step.name === 'amount' && (
            <AmountStep
              food={step.food}
              lastAmount={lastAmount(step.food)}
              addLabel={target.kind === 'diary' ? t('common.add') : t('picker.addToMeal')}
              onAdd={(g, keepOpen) => commit(step.food, g, keepOpen)}
              onFavorito={() => asegurar(step.food)}
              allowContinue={target.kind === 'diary'}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------

function Browse({
  target, query, setQuery, recent, foods, onPick, onQuickAdd, onProduct, onMeal, onDescribir, onScan, onCreate,
}: {
  target: PickerTarget;
  query: string;
  setQuery: (q: string) => void;
  recent: RecentFood[];
  foods: FoodItem[];
  onPick: (food: FoodItem) => void;
  onQuickAdd: (r: RecentFood) => void;
  onProduct: (p: OffProduct) => void;
  onMeal: (meal: Meal) => void;
  onDescribir: (frase: string) => void;
  onScan: () => void;
  onCreate: () => void;
}) {
  const { t } = useI18n();
  const { meals } = useMeals();
  const [tab, setTab] = useState<Tab>('recent');
  const deferred = useDeferredValue(query.trim());
  const [off, setOff] = useState<{ term: string; loading: boolean; items: OffProduct[]; error?: boolean } | null>(null);
  const abort = useRef<AbortController>();
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (finePointer()) searchRef.current?.focus();
  }, []);
  useEffect(() => () => abort.current?.abort(), []);

  // Rank by how often/recently you used a food.
  const usage = useMemo(() => {
    const m = new Map<string, number>();
    recent.forEach((r, i) => m.set(r.food.barcode, (r.uses || 1) * 5 + (recent.length - i)));
    return m;
  }, [recent]);

  const todos = useMemo(() => conGenericos(foods), [foods]);
  const nombres = useMemo(() => nombresDe(foods), [foods]);
  const results = useMemo(
    () => (deferred ? searchFoods(todos, deferred, (f) => usage.get(f.barcode) ?? 0).slice(0, 60) : []),
    [todos, deferred, usage],
  );
  const trozos = useMemo(() => (deferred ? leerFrase(deferred, nombres) : []), [deferred, nombres]);
  const frase = pareceFrase(trozos);

  const searchOnline = async () => {
    const term = query.trim();
    if (!term) return;
    abort.current?.abort();
    abort.current = new AbortController();
    setOff({ term, loading: true, items: [] });
    try {
      const items = await searchProducts(term, abort.current.signal);
      setOff({ term, loading: false, items });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setOff({ term, loading: false, items: [], error: true });
    }
  };

  const { favoritos } = useFavoritos();
  const favs = useMemo(
    () => foods.filter((f) => favoritos.has(f.barcode)).map((food): RecentFood => recent.find((r) => r.food.barcode === food.barcode) ?? { food, lastUsed: 0, uses: 0 }),
    [foods, favoritos, recent],
  );

  const showMeals = target.kind === 'diary';
  const effectiveTab: Tab = tab === 'recent' && recent.length === 0 ? 'all' : tab;

  return (
    <div className="space-y-3">
      <div className="sticky top-0 z-10 flex gap-2 bg-white pb-1">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              if (results[0]) onPick(results[0]);
              else if (frase) onDescribir(query.trim());
            }}
            placeholder={t('picker.searchPlaceholder')}
            className="h-11 pl-9 pr-9 text-base"
            enterKeyHint="search"
            autoComplete="off"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setOff(null);
                searchRef.current?.focus();
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted"
              aria-label={t('picker.clearSearch')}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <Button variant="outline" size="icon" className="h-11 w-11" onClick={onScan} aria-label={t('picker.titleScan')}>
          <ScanLine className="h-5 w-5" />
        </Button>
      </div>

      {deferred ? (
        <>
          {frase && (
            <Button className="h-auto min-h-11 w-full whitespace-normal py-2" onClick={() => onDescribir(query.trim())}>
              <ListPlus /> Leer {trozos.length === 1 ? 'la cantidad' : `los ${trozos.length} alimentos`}
            </Button>
          )}
          {results.length > 0 ? (
            <List>
              {results.map((food) => (
                <FoodLine key={food.barcode} food={food} onClick={() => onPick(food)} />
              ))}
            </List>
          ) : !frase && (
            <p className="py-3 text-center text-sm text-muted-foreground">{t('picker.noMatch')}</p>
          )}

          {off?.term === query.trim() ? (
            <div className="space-y-2 pt-1">
              <SectionTitle icon={Globe}>Open Food Facts</SectionTitle>
              {off.loading ? (
                <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
              ) : off.error ? (
                <p className="text-center text-sm text-destructive">{t('picker.searchFailed')}</p>
              ) : off.items.length ? (
                <List>
                  {off.items.map((p) => (
                    <button key={p.barcode} type="button" onClick={() => onProduct(p)} className={lineClass}>
                      <LineText title={p.name} subtitle={p.brand} alimentos={[p]} />
                      <span className="whitespace-nowrap text-sm text-muted-foreground">{cifra(p.nutritionalInfo, 'calories')} kcal/100g</span>
                    </button>
                  ))}
                </List>
              ) : (
                <p className="text-center text-sm text-muted-foreground">{t('picker.nothingFound')}</p>
              )}
            </div>
          ) : (
            <Button variant="outline" className="h-11 w-full" onClick={searchOnline}>
              <Globe /> {t('picker.searchOff', { term: query.trim() })}
            </Button>
          )}
          <Button variant="ghost" className="h-11 w-full" onClick={onCreate}>
            <Plus /> {t('picker.createManual', { term: query.trim() })}
          </Button>
        </>
      ) : (
        <>
          <Button variant="outline" className="h-11 w-full" onClick={() => onDescribir('')}>
            <ListPlus /> Escribir o dictar varios
          </Button>
          <div className="flex flex-wrap gap-1.5">
            <Chip active={effectiveTab === 'recent'} onClick={() => setTab('recent')} disabled={!recent.length}>{t('picker.tabRecent')}</Chip>
            <Chip active={effectiveTab === 'favoritos'} onClick={() => setTab('favoritos')}>Favoritos</Chip>
            {showMeals && <Chip active={effectiveTab === 'meals'} onClick={() => setTab('meals')}>{t('picker.tabMeals')}</Chip>}
            <Chip active={effectiveTab === 'all'} onClick={() => setTab('all')}>{t('picker.tabAll')}</Chip>
          </div>

          {effectiveTab === 'recent' && (
            <List>
              {recent.map((r) => <FilaRapida key={r.food.barcode} r={r} onPick={onPick} onQuickAdd={onQuickAdd} />)}
            </List>
          )}

          {effectiveTab === 'favoritos' && (
            favs.length ? (
              <List>
                {favs.map((r) => <FilaRapida key={r.food.barcode} r={r} onPick={onPick} onQuickAdd={onQuickAdd} />)}
              </List>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">Aún no hay favoritos. Abre un alimento y toca la estrella.</p>
            )
          )}

          {effectiveTab === 'meals' && (
            meals.length ? (
              <List>
                {meals.map((meal) => (
                  <button key={meal.id} type="button" onClick={() => onMeal(meal)} className={lineClass}>
                    <LineText title={meal.name} subtitle={`${meal.foods.length} ${meal.foods.length === 1 ? t('meals.itemSingular') : t('meals.itemPlural')}`} alimentos={meal.foods.map((f) => f.food)} />
                    <span className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">
                      {Math.round(meal.totalNutrition.calories)} kcal
                    </span>
                  </button>
                ))}
              </List>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">{t('picker.noMealsYet')}</p>
            )
          )}

          {effectiveTab === 'all' && (
            foods.length ? (
              <List>
                {foods.map((food) => (
                  <FoodLine key={food.barcode} food={food} onClick={() => onPick(food)} />
                ))}
              </List>
            ) : (
              <p className="py-6 text-center text-sm text-muted-foreground">{t('picker.noItemsYet')}</p>
            )
          )}
        </>
      )}
    </div>
  );
}

/** Un alimento con su última cantidad y un botón para añadirlo de un toque. */
function FilaRapida({ r, onPick, onQuickAdd }: { r: RecentFood; onPick: (food: FoodItem) => void; onQuickAdd: (r: RecentFood) => void }) {
  const { t } = useI18n();
  const amount = r.lastAmount ?? r.food.servingSize;
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => onPick(r.food)} className={cn(lineClass, 'min-w-0 flex-1')}>
        <LineText title={r.food.name} subtitle={r.food.brand} alimentos={[r.food]} />
        <span className="whitespace-nowrap text-right text-sm text-muted-foreground tabular-nums">
          {round(amount, 1)} g<br />
          {Math.round(nutritionFor(r.food, amount).calories)} kcal
        </span>
      </button>
      <Button
        variant="outline"
        size="icon"
        className="h-10 w-10 flex-shrink-0"
        onClick={() => onQuickAdd(r)}
        aria-label={`${t('common.add')} ${round(amount, 1)} g ${r.food.name}`}
        title={`${t('common.add')} ${round(amount, 1)} g`}
      >
        <Plus className="h-5 w-5" />
      </Button>
    </div>
  );
}

function AmountStep({
  food, lastAmount, addLabel, onAdd, onFavorito, allowContinue,
}: {
  food: FoodItem;
  lastAmount?: number;
  addLabel: string;
  onAdd: (grams: number, keepOpen: boolean) => void;
  onFavorito: () => void;
  allowContinue: boolean;
}) {
  const { t } = useI18n();
  const { favoritos, alternar } = useFavoritos();
  const favorito = favoritos.has(food.barcode);
  const [amount, setAmount] = useState(String(round(lastAmount ?? food.servingSize ?? 100, 1)));
  const grams = parseAmount(amount);
  const n = nutritionFor(food, grams);
  const per100 = food.nutritionalInfo;
  const por100 = (k: Nutriente) => (per100.sinDato?.includes(k) ? '?' : aTexto(per100[k]));
  const generico = genericoDe(food.barcode);
  const presets = [
    ...(lastAmount ? [{ label: `${round(lastAmount, 1)} g · ${t('picker.last')}`, value: lastAmount }] : []),
    // Medidas caseras: son aproximadas, y así se dice.
    ...Object.entries(generico?.medidas ?? {}).filter(([k]) => k !== 'r').slice(0, 4).map(([k, g]) => ({ label: `1 ${k === 'u' ? 'unidad' : k} ≈ ${round(g, 1)} g`, value: g })),
    { label: `${round(food.servingSize, 1)} g · ${t('picker.portion')}`, value: food.servingSize },
    { label: '50 g', value: 50 },
    { label: '100 g', value: 100 },
    { label: '200 g', value: 200 },
    ...(food.totalWeight > 0 && food.totalWeight <= 1000 ? [{ label: `${round(food.totalWeight, 1)} g · ${t('picker.pack')}`, value: food.totalWeight }] : []),
  ];

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-lg font-semibold leading-snug">{food.name}</h3>
          <Button variant="ghost" size="icon" className="-mt-1.5 h-10 w-10 flex-none" aria-label="Favorito" aria-pressed={favorito} onClick={() => { onFavorito(); alternar(food.barcode); }}>
            <Star className={cn('h-5 w-5', favorito && 'fill-amber-400 text-amber-500')} />
          </Button>
        </div>
        <p className="text-sm text-muted-foreground">
          {[food.brand, `${t('picker.per100g')}: ${Math.round(per100.calories)} kcal · P ${por100('protein')} · H ${por100('carbs')} · G ${por100('fat')}`]
            .filter(Boolean)
            .join(' — ')}
        </p>
        <p className="text-xs text-muted-foreground">Fuente: {textoOrigen(food.origen)}{generico?.nota && ` (${generico.nota})`}</p>
      </div>

      <AvisoAlergia alimentos={[food]} />

      <AmountInput value={amount} onChange={setAmount} unit={food.servingUnit} presets={presets} onSubmit={() => grams > 0 && onAdd(grams, false)} />

      <div className="flex items-center justify-between rounded-lg bg-gray-50 p-3">
        <MacroPills n={n} />
        <span className="whitespace-nowrap text-sm font-medium text-gray-700 tabular-nums">
          {formatPrice(costFor(food, grams), food.price.currency)}
        </span>
      </div>
      {food.totalWeight <= 0 || food.price.amount <= 0 ? (
        <p className="-mt-3 text-xs text-muted-foreground">{t('picker.noPriceHint')}</p>
      ) : null}

      <div className="flex gap-2">
        {allowContinue && (
          <Button variant="outline" className="h-12" disabled={grams <= 0} onClick={() => onAdd(grams, true)}>
            {t('picker.addMore')}
          </Button>
        )}
        <Button className="h-12 flex-1 text-base" disabled={grams <= 0} onClick={() => onAdd(grams, false)}>
          {addLabel}
        </Button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

const lineClass =
  'flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-gray-50 active:bg-gray-100';

function List({ children }: { children: React.ReactNode }) {
  return <div className="divide-y divide-gray-100 rounded-xl border border-gray-100">{children}</div>;
}

function LineText({ title, subtitle, alimentos }: { title: string; subtitle?: string; alimentos: FoodItem[] | OffProduct[] }) {
  return (
    <span className="min-w-0">
      <span className="block truncate font-medium">{title}</span>
      {subtitle && <span className="block truncate text-sm text-muted-foreground">{subtitle}</span>}
      <AvisoAlergia corto alimentos={alimentos} />
    </span>
  );
}

function FoodLine({ food, onClick }: { food: FoodItem; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={lineClass}>
      <LineText title={food.name} subtitle={food.brand || (food.origen?.base === 'usda' ? 'Genérico' : undefined)} alimentos={[food]} />
      <span className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">
        {Math.round(food.nutritionalInfo.calories)} kcal/100g
      </span>
    </button>
  );
}

function Chip({ active, disabled, onClick, children }: { active: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'rounded-full px-3.5 py-1.5 text-sm transition-colors disabled:opacity-40',
        active ? 'bg-primary text-primary-foreground' : 'bg-muted text-gray-700 hover:bg-gray-200',
      )}
    >
      {children}
    </button>
  );
}

function SectionTitle({ icon: Icon, children }: { icon: typeof Globe; children: React.ReactNode }) {
  return (
    <h4 className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
      <Icon className="h-4 w-4" /> {children}
    </h4>
  );
}
