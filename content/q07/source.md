# Вопрос 7. Современные форматы представления данных, переход от XML к JSON. Введение в маршаллинг. Пример преобразования объекта в JSON/XML

> **TL;DR.** XML — расширяемый, строгий, схемный формат; JSON — компактный, человекочитаемый и нативный для JavaScript, поэтому стал основным форматом REST-API. Маршаллинг — отображение объекта в формат обмена и обратно. Пример: объект `User` → JSON через Gson/Jackson, → XML через JAXB.

### XML vs JSON

| Критерий | XML | JSON |
|---|---|---|
| Синтаксис | теги, атрибуты, пространства имён | объекты `{}`, массивы `[]`, пары ключ-значение |
| Объём | больше | компактнее |
| Схема | XSD, DTD | JSON Schema, OpenAPI (не встроена) |
| Типы | всё текст, нужна схема | числа, строки, boolean, null, массивы, объекты |
| Читаемость | ниже | выше |
| Применение | SOAP, конфиги, документы, legacy | REST, AJAX, NoSQL, конфиги, обмен |
| Валидация | строгая через XSD | зависит от схемы/кода |

**Переход XML → JSON** произошёл с распространением REST и SPA: JSON легче парсится в JavaScript, меньше по размеру, проще в отладке. XML остаётся там, где нужны схемы, пространства имён, подпись/шифрование, сложные документы (SOAP, BPMN, XHTML, конфигурации).

### Маршаллинг

**Маршаллинг** — преобразование объектной модели в формат представления (XML/JSON) с учётом правил отображения полей, типов, вложенности; обратный процесс — **unmarshalling** (демаршаллинг).

**Этапы:**

1. Выбрать формат и библиотеку.
2. Настроить отображение (аннотации/конфигурация).
3. Сериализовать объект.
4. При необходимости — валидировать и передать.
5. На принимающей стороне — десериализовать в объект.

### Пример: объект → JSON (Gson)

```java
class User {
    private String firstName;
    private String lastName;
    private int age;
    // конструкторы, геттеры/сеттеры
}

User user = new User("Peter", "Flemming", 30);
Gson gson = new Gson();
String json = gson.toJson(user);
// {"firstName":"Peter","lastName":"Flemming","age":30}

User restored = gson.fromJson(json, User.class);
```

### Пример: объект → XML (JAXB)

```java
@XmlRootElement(name = "user")
@XmlAccessorType(XmlAccessType.FIELD)
class User {
    @XmlAttribute private int id;
    private String firstName;
    private String lastName;
    // конструктор по умолчанию, геттеры/сеттеры
}

JAXBContext ctx = JAXBContext.newInstance(User.class);
Marshaller marshaller = ctx.createMarshaller();
marshaller.setProperty(Marshaller.JAXB_FORMATTED_OUTPUT, true);
marshaller.marshal(user, new File("user.xml"));
```

Результат:

```xml
<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<user id="1">
    <firstName>Peter</firstName>
    <lastName>Flemming</lastName>
</user>
```
