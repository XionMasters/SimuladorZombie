# Cómo participar

Se aceptan ideas, frases, avisos de errores y código. No hace falta saber programar para ayudar.

## Sin programar

- **¿Se te ocurrió algo?** Contalo en [una idea nueva](https://github.com/XionMasters/SimuladorZombie/issues/new?template=idea.yml).
- **¿Algo falló o una historia no tiene sentido?** [Avisá del error](https://github.com/XionMasters/SimuladorZombie/issues/new?template=error.yml). El número de historia ayuda mucho, porque repite la misma partida.
- **¿Una frase suena mal?** También sirve. El texto es la mitad del programa.

## Con código

1. Hacé un *fork* y cloná tu copia.
2. Abrí el programa con `python servidor.py` (o `iniciar.bat` en Windows).
3. Hacé el cambio y corré las pruebas. Necesitan Node.js:

   ```
   node prueba_historias.js
   node prueba.js
   ```

4. Mandá un *pull request* contando qué cambia y por qué. Si es algo grande, abrí antes una idea para charlarlo.

El proyecto no usa bibliotecas ni archivos de audio, y los personajes con IA son opcionales. La intención es que siga así: se baja y funciona, sin claves ni cuentas.

## Agregar una situación nueva

Es la forma más fácil de empezar. Las situaciones de convivencia están en la lista `ESCENAS`, al principio de `historias.js`. Cada una es una función que mira si puede pasar en esa casa y, si pasa, la cuenta y devuelve `true`.

```js
function mate(S, g, en, ad, st) {
  const p = ad.find(x => x.soc > 0.6 && !x.mate);
  if (!p || S.noche() || !S.puede('mate', 4)) return false;
  p.mate = true;
  const e = S.hecho('mate', [p], [
    '{0} encuentra yerba en el fondo de un cajón y arma una ronda',
    '{0} calienta agua y pasa el mate sin decir nada',
  ], { sub: '{0} había compartido el último mate', peso: 2 });
  for (const q of en) S.siente(q, p, 0.1, e);
  return true;
},
```

Lo que recibe:

| | |
|---|---|
| `S` | la historia completa |
| `g` | el grupo de esa casa (`g.lider`, `g.m`, `g.base`) |
| `en` | quienes están en la casa |
| `ad` | mayores de 15 años sin nada que hacer en ese momento |
| `st` | la despensa (`st.comida`, `st.balas`, `st.armas`, `st.remedios`) |

Lo que más se usa:

- `S.hecho(tipo, personas, texto, opciones)` anota lo que pasó y devuelve su número. En el texto, `{0}` y `{1}` son las personas, en orden. Si el texto es una lista, elige entre las formas menos usadas.
- `S.siente(a, b, cuánto, hecho)` cambia lo que `a` siente por `b`, entre -1 y 1.
- `S.puede(tipo, máximo)` evita que la situación se repita de más.
- `S.rnd()` da un número al azar. **No uses `Math.random()`:** el mismo número de historia tiene que contar siempre lo mismo.
- `S.o(p, 'sola', 'solo')` elige la palabra según el género de la persona.

En las opciones de `hecho`:

- `causas` es la lista de hechos que lo provocaron. Es lo más importante: con eso el narrador arma los relatos.
- `sub` cuenta el mismo hecho como recuerdo: “{0} había…”.
- `peso` va de 1 (cotidiano) a 5 (inolvidable).

Una buena situación cambia algo: un vínculo, la comida, la puerta, la culpa de alguien. Si no deja consecuencias, el narrador casi no la va a usar.

## Tono

Las frases son cortas, en presente y en español rioplatense. Cuentan lo que se ve, sin explicar lo que la persona siente. Hay violencia, pero sin detalles sangrientos, sobre todo si hay chicos.

## Al participar

Tratá bien a los demás. Lo que aportes se publica con la misma [licencia MIT](LICENSE) del proyecto.
