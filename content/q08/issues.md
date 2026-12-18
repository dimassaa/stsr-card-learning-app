# q08 — неясности источника

- Фраза «`transient`/`@Expose` исключают поле» неоднозначна. Рядом в источнике сказано, что `@Expose` работает вместе с `excludeFieldsWithoutExposeAnnotation()` (то есть при этой настройке исключаются поля без `@Expose`), а в примере кода `transient` отмечен комментарием «не сериализуется». В карточках проверяются только однозначные формулировки: `@SerializedName` задаёт имя поля в JSON, `@Expose` работает вместе с `excludeFieldsWithoutExposeAnnotation()`, поле `password` объявлено `transient` и не сериализуется.
