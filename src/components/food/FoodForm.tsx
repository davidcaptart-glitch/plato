import { useMemo, useState, type ReactNode } from 'react';
import { Loader2, RefreshCw, ScanLine, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { saveFood, textoOrigen, type FoodDraft } from '@/data/foods';
import { lookupBarcode, offToDraft } from '@/data/openFoodFacts';
import { leerAlergenosAlimento, type AlergenosAlimento } from '@/data/alergenos';
import type { FoodItem, Nutriente, Origen } from '@/data/types';
import { useFoods } from '@/hooks/data';
import { formatPrice, getDefaultCurrency, rememberCurrency } from '@/lib/currency';
import { useI18n } from '@/lib/i18n';
import { caloriesFromMacros, leerNutrientes, NUTRIENT_KEYS, num } from '@/lib/nutrition';
import { background } from '@/lib/notify';
import { round } from '@/lib/format';
import { cn } from '@/lib/utils';
import { CampoAlergenos, SIN_ALERGENOS } from './CampoAlergenos';
import { BarcodeScanner } from './BarcodeScanner';
import { LeerEtiqueta } from './LeerEtiqueta';
import type { Etiqueta } from '@/reconocer/etiqueta';

type Fields = Record<
  'barcode' | 'name' | 'brand' | 'totalWeight' | 'price' | 'currency' | 'store' | 'servingSize' |
  'calories' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar' | 'sodium',
  string
>;

const str = (n: number | undefined) => (n === undefined || n === null || !Number.isFinite(n) ? '' : String(round(n, 2)));
const parse = (s: string) => num(s.replace(',', '.'));

function toFields(f?: Partial<FoodDraft> | null): Fields {
  const n = f?.nutritionalInfo;
  const valor = (k: Nutriente) => (!n || n.sinDato?.includes(k) ? '' : str(n[k]));
  return {
    barcode: f?.barcode ?? '',
    name: f?.name ?? '',
    brand: f?.brand ?? '',
    totalWeight: f?.totalWeight ? str(f.totalWeight) : '',
    price: f?.price?.amount ? str(f.price.amount) : '',
    currency: f?.price?.currency || getDefaultCurrency(),
    store: f?.price?.store ?? '',
    servingSize: str(f?.servingSize ?? 100),
    calories: valor('calories'),
    protein: valor('protein'),
    carbs: valor('carbs'),
    fat: valor('fat'),
    fiber: valor('fiber'),
    sugar: valor('sugar'),
    sodium: valor('sodium'),
  };
}

/**
 * Create or edit a food. Nutrition is entered per 100 g, the price for the
 * whole package – exactly as printed on the label.
 */
export function FoodForm({
  existing, prefill, onSaved, onCancel, onDelete, submitLabel,
}: {
  existing?: FoodItem | null;
  prefill?: Partial<FoodDraft> | null;
  onSaved: (food: FoodItem) => void;
  onCancel: () => void;
  /** Shows a Delete button when editing an existing item. */
  onDelete?: (food: FoodItem) => void;
  submitLabel?: string;
}) {
  const { t } = useI18n();
  const { foods } = useFoods();
  const [editing, setEditing] = useState<FoodItem | null>(existing ?? null);
  const [f, setF] = useState<Fields>(() => toFields(existing ?? prefill));
  const [alergenos, setAlergenos] = useState<AlergenosAlimento>((existing ?? prefill)?.alergenos ?? SIN_ALERGENOS);
  /** De dónde salió lo que hay en pantalla, para saber si luego se cambia a mano. */
  const [base, setBase] = useState<{ origen?: Origen; f: Fields; alergenos: AlergenosAlimento }>(() => ({
    origen: existing ? existing.origen : prefill?.origen ?? { base: 'manual' }, f, alergenos,
  }));
  const cargar = (campos: Fields, food: Partial<FoodDraft>) => {
    const a = food.alergenos ?? SIN_ALERGENOS;
    setF(campos);
    setAlergenos(a);
    setDudosos([]);
    setBase({ origen: food.origen, f: campos, alergenos: a });
  };
  const [scanning, setScanning] = useState(false);
  const [looking, setLooking] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const set = (key: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setF((p) => ({ ...p, [key]: e.target.value }));
    setDudosos((d) => d.filter((k) => k !== key));
  };
  /** Valores leídos en una foto que conviene mirar. */
  const [dudosos, setDudosos] = useState<Nutriente[]>([]);
  const aviso = (k: Nutriente) => (dudosos.includes(k) ? 'Comprueba' : undefined);
  const marca = (k: Nutriente) => (dudosos.includes(k) ? 'border-amber-500 ring-1 ring-amber-500' : undefined);
  const deFoto = (e: Etiqueta) => {
    const campos = { ...f, ...Object.fromEntries(Object.entries(e.valores).map(([k, v]) => [k, str(v)])) };
    setF(campos);
    setDudosos(e.por100 ? e.dudosos : (Object.keys(e.valores) as Nutriente[]));
    setBase((b) => ({ ...b, origen: { base: 'etiqueta', consultado: Date.now() }, f: campos }));
  };

  const macroKcal = caloriesFromMacros({ protein: parse(f.protein), carbs: parse(f.carbs), fat: parse(f.fat) });
  const costPer100 = parse(f.totalWeight) > 0 ? (parse(f.price) / parse(f.totalWeight)) * 100 : null;
  const errors = useMemo(
    () => ({
      name: !f.name.trim(),
      calories: f.calories.trim() === '' && macroKcal === 0,
    }),
    [f.name, f.calories, macroKcal],
  );

  const applyBarcode = async (code: string) => {
    setScanning(false);
    setF((p) => ({ ...p, barcode: code }));
    const known = foods.find((x) => x.barcode === code);
    if (known) {
      toast.info(t('foodForm.alreadyInItems', { name: known.name }));
      setEditing(known);
      cargar(toFields(known), known);
      return;
    }
    setLooking(true);
    try {
      const product = await lookupBarcode(code);
      if (product) {
        const draft = offToDraft(product);
        cargar({ ...toFields(draft), price: f.price, store: f.store, currency: f.currency }, draft);
        toast.success(t('foodForm.filledOff'));
      } else {
        setBase((b) => ({ ...b, origen: { base: 'manual' } }));
        toast.info(t('foodForm.notFoundOff'));
      }
    } catch {
      toast.error(t('picker.offError'));
    } finally {
      setLooking(false);
    }
  };

  /** Vuelve a pedir la ficha de un alimento guardado: precio, tienda, nombre y ración no se tocan. */
  const actualizar = async (code: string) => {
    setLooking(true);
    try {
      const product = await lookupBarcode(code);
      if (!product) return void toast.info(t('foodForm.notFoundOff'));
      const nuevo = toFields(offToDraft(product));
      const campos = { ...f, ...Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, nuevo[k]])) };
      cargar(campos, product);
      toast.success('Datos actualizados. Revísalos y guarda.');
    } catch {
      toast.error(t('picker.offError'));
    } finally {
      setLooking(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (errors.name || errors.calories) {
      setShowErrors(true);
      return;
    }
    const barcode = editing?.barcode || f.barcode.trim() || `manual-${Date.now()}`;
    const previous = editing ?? foods.find((x) => x.barcode === barcode) ?? null;
    const cambiado = NUTRIENT_KEYS.some((k) => f[k] !== base.f[k]) || JSON.stringify(leerAlergenosAlimento(alergenos)) !== JSON.stringify(leerAlergenosAlimento(base.alergenos));
    const origen = (base.origen?.base === 'off' || base.origen?.base === 'usda') && cambiado ? { ...base.origen, editado: true } : base.origen;
    const dato = (s: string) => s.trim().replace(',', '.');
    const sinMacros = !f.protein.trim() || !f.carbs.trim() || !f.fat.trim();
    const draft: FoodDraft = {
      barcode,
      name: f.name.trim(),
      brand: f.brand.trim(),
      servingSize: parse(f.servingSize) || 100,
      servingUnit: previous?.servingUnit || 'g',
      totalWeight: parse(f.totalWeight),
      price: {
        amount: parse(f.price),
        currency: f.currency.trim().toUpperCase() || getDefaultCurrency(),
        store: f.store.trim(),
        date: previous && previous.price.amount === parse(f.price) ? previous.price.date : Date.now(),
      },
      // Lo que se deja en blanco es «sin dato». Las calorías salen de los macros, si están los tres.
      nutritionalInfo: leerNutrientes({
        ...Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, dato(f[k])])),
        ...(f.calories.trim() === '' ? { calories: round(macroKcal), sinDato: sinMacros ? ['calories'] : [] } : {}),
      }),
      source: origen?.base === 'off' ? 'api' : origen ? 'manual' : previous?.source ?? 'manual',
      ...(origen?.base === 'off' && origen.id ? { openFoodFactsId: origen.id } : {}),
      ...(origen ? { origen } : {}),
      alergenos,
    };
    rememberCurrency(draft.price.currency);
    const { food, saved } = saveFood(draft);
    background(saved, t('foodForm.saveError'));
    toast.success(previous ? t('foodForm.updatedToast', { name: food.name }) : t('foodForm.savedToast', { name: food.name }));
    onSaved(food);
  };

  if (scanning) return <BarcodeScanner onDetected={applyBarcode} onCancel={() => setScanning(false)} />;

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {!editing && (
        <Button type="button" variant="outline" className="h-11 w-full" onClick={() => setScanning(true)} disabled={looking}>
          {looking ? <Loader2 className="animate-spin" /> : <ScanLine />}
          {looking ? t('picker.lookingUp') : f.barcode ? t('foodForm.scanAgain', { code: f.barcode }) : t('foodForm.scanToFill')}
        </Button>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field label={t('foodForm.name')} className="col-span-2" error={showErrors && errors.name ? t('common.required') : undefined}>
          <Input value={f.name} onChange={set('name')} autoComplete="off" />
        </Field>
        <Field label={t('foodForm.brand')}>
          <Input value={f.brand} onChange={set('brand')} autoComplete="off" />
        </Field>
        <Field label={t('foodForm.portion')} hint={t('foodForm.defaultAmount')}>
          <Input inputMode="decimal" value={f.servingSize} onChange={set('servingSize')} />
        </Field>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">{t('foodForm.price')}</legend>
        <div className="grid grid-cols-3 gap-3">
          <Field label={t('foodForm.packagePrice')}>
            <Input inputMode="decimal" value={f.price} onChange={set('price')} placeholder="0,00" />
          </Field>
          <Field label={t('foodForm.packageWeight')}>
            <Input inputMode="decimal" value={f.totalWeight} onChange={set('totalWeight')} placeholder="500" />
          </Field>
          <Field label={t('foodForm.currency')}>
            <Input value={f.currency} onChange={set('currency')} maxLength={3} className="uppercase" />
          </Field>
          <Field label={t('foodForm.store')} className="col-span-3">
            <Input value={f.store} onChange={set('store')} autoComplete="off" />
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">
          {costPer100 !== null
            ? t('foodForm.costPer100', { price: formatPrice(costPer100, f.currency || getDefaultCurrency()) })
            : t('foodForm.addPriceHint')}
        </p>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="flex w-full items-center justify-between text-sm font-semibold">
          {t('foodForm.nutrition')} <span className="rounded bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground">{t('picker.per100g')}</span>
        </legend>
        <LeerEtiqueta onLeida={deFoto} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label={t('macro.calories')} error={showErrors && errors.calories ? t('common.required') : undefined} hint={aviso('calories')}>
            <Input
              className={marca('calories')}
              inputMode="decimal"
              value={f.calories}
              onChange={set('calories')}
              placeholder={macroKcal ? String(round(macroKcal)) : 'kcal'}
            />
          </Field>
          <Field label={`${t('macro.protein')} (g)`} hint={aviso('protein')}><Input className={marca('protein')} inputMode="decimal" value={f.protein} onChange={set('protein')} /></Field>
          <Field label={`${t('macro.carbs')} (g)`} hint={aviso('carbs')}><Input className={marca('carbs')} inputMode="decimal" value={f.carbs} onChange={set('carbs')} /></Field>
          <Field label={`${t('macro.fat')} (g)`} hint={aviso('fat')}><Input className={marca('fat')} inputMode="decimal" value={f.fat} onChange={set('fat')} /></Field>
          <Field label={`${t('macro.fiber')} (g)`} hint={aviso('fiber')}><Input className={marca('fiber')} inputMode="decimal" value={f.fiber} onChange={set('fiber')} /></Field>
          <Field label={`${t('macro.sugar')} (g)`} hint={aviso('sugar')}><Input className={marca('sugar')} inputMode="decimal" value={f.sugar} onChange={set('sugar')} /></Field>
          <Field label={`${t('macro.sodium')} (mg)`} hint={aviso('sodium')}><Input className={marca('sodium')} inputMode="decimal" value={f.sodium} onChange={set('sodium')} /></Field>
        </div>
        <p className="text-xs text-muted-foreground">Deja en blanco lo que no ponga la etiqueta. Escribe 0 solo si pone 0.</p>
        {f.calories.trim() === '' && macroKcal > 0 && (
          <p className="text-xs text-muted-foreground">{t('foodForm.caloriesCalcHint', { kcal: round(macroKcal) })}</p>
        )}
      </fieldset>

      <CampoAlergenos valor={alergenos} onCambio={setAlergenos} />

      <div className="space-y-2 text-xs text-muted-foreground">
        <p>Fuente: {textoOrigen(base.origen)}</p>
        {editing && base.origen?.base === 'off' && (
          <Button type="button" variant="outline" size="sm" className="h-10" disabled={looking} onClick={() => void actualizar(base.origen?.id ?? editing.barcode)}>
            {looking ? <Loader2 className="animate-spin" /> : <RefreshCw />} Actualizar datos
          </Button>
        )}
      </div>

      <div className="flex gap-2 pt-1">
        <Button type="button" variant="outline" className="h-12" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" className="h-12 flex-1 text-base">
          {submitLabel ?? t('common.save')}
        </Button>
      </div>
      {editing && onDelete && (
        <Button type="button" variant="ghost" className="h-10 w-full text-destructive hover:text-destructive" onClick={() => onDelete(editing)}>
          <Trash2 /> {t('items.deleteBtn')}
        </Button>
      )}
    </form>
  );
}

function Field({ label, hint, error, className, children }: {
  label: string;
  hint?: string;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  // Wrapping <label> associates the text with the input for screen readers.
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 flex items-baseline justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        {error ? <span className="text-destructive">{error}</span> : hint && <span className="font-normal">{hint}</span>}
      </span>
      {children}
    </label>
  );
}
