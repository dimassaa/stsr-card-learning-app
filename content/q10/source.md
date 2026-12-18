# Вопрос 10. Возможности и применение JAXB. Интеграция и способы реализации парсеров в ПО

> **TL;DR.** JAXB (Java Architecture for XML Binding) — API маршаллинга Java-объектов в XML и обратно на основе аннотаций. Точка входа — `JAXBContext`, преобразование — `Marshaller`/`Unmarshaller`. JAXB удобен для полного чтения XML в объекты; для больших документов используют потоковые SAX/StAX, для дерева — DOM. С Java 11 JAXB вынесен из JDK и подключается отдельной зависимостью (Jakarta XML Binding).

### JAXB: назначение

- Отображение Java-классов на XML (аналог ORM для XML).
- Генерация XML из объектов (**marshal**) и объектов из XML (**unmarshal**).
- Работа со схемами XSD (генерация классов `xjc`, валидация).
- Удобен, когда XML целиком помещается в память и нужен объектный доступ.

### Аннотации

| Аннотация | Назначение |
|---|---|
| `@XmlRootElement(name = "student")` | корневой элемент |
| `@XmlType(propOrder = {...})` | порядок элементов |
| `@XmlElement(name = "lang")` | имя элемента |
| `@XmlAttribute` | поле как атрибут |
| `@XmlTransient` | исключить поле |
| `@XmlElementWrapper` | обёртка коллекции |
| `@XmlAccessorType(XmlAccessType.FIELD)` | доступ по полям |
| `@XmlSeeAlso` | связанные классы |

### Пример

```java
@XmlRootElement(name = "Student")
@XmlType(propOrder = {"name", "age", "language"})
public class Student {
    private int id;
    private String name;
    private int age;
    private String language;
    private String password;

    public Student() {} // обязателен

    @XmlAttribute
    public int getId() { return id; }

    @XmlTransient
    public String getPassword() { return password; }

    @XmlElement(name = "lang")
    public String getLanguage() { return language; }
    // геттеры/сеттеры
}
```

```java
// marshal
JAXBContext context = JAXBContext.newInstance(Student.class);
Marshaller marshaller = context.createMarshaller();
marshaller.setProperty(Marshaller.JAXB_FORMATTED_OUTPUT, true);
marshaller.marshal(student, new File("student.xml"));

// unmarshal
Unmarshaller unmarshaller = context.createUnmarshaller();
Student restored = (Student) unmarshaller.unmarshal(new File("student.xml"));
```

### Классификация XML-парсеров

| API | Модель | Память | Когда использовать |
|---|---|---|---|
| **DOM** | дерево `Node` | весь документ | небольшой XML, нужен произвольный доступ |
| **SAX** | события, push | минимум | большие документы, потоковая обработка |
| **StAX** | события, pull | минимум | большие документы, удобнее SAX |
| **JAXB** | объекты Java | весь документ | полное чтение в POJO, интеграция с бизнес-логикой |

**SAX:** обработчик реализует `startDocument`, `startElement`, `characters`, `endElement`, `endDocument`; события приходят от парсера (push). **StAX:** приложение само запрашивает события (`XMLStreamReader`), модель pull. **DOM:** строится дерево, методы `getNodeName`, `getChildNodes`, `getAttributes`, `getTextContent`.

### Интеграция в ПО

1. **Слой интеграции/адаптер:** парсер инкапсулируется в отдельном классе/сервисе, бизнес-логика получает уже готовые DTO.
2. **Валидация:** XSD перед разбором (`SchemaFactory`), обработка ошибок.
3. **Выбор API по размеру:** маленькие файлы — DOM/JAXB; большие/потоковые — SAX/StAX.
4. **Безопасность:** отключать внешние сущности (XXE) — `XMLConstants.FEATURE_SECURE_PROCESSING`, запрет DTD.
5. **Современный вариант:** Jackson XML (`XmlMapper`) как альтернатива JAXB; JAXB в Jakarta EE — `jakarta.xml.bind`.
