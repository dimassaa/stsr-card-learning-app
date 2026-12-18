# Вопрос 50. Полиморфизм

> **TL;DR.** Полиморфизм — способность одного интерфейса/базового типа представлять разные реализации. В Java: перегрузка (compile-time, overloading) и переопределение (runtime, overriding, dynamic dispatch). Позволяет писать код против абстракции, подставлять реализации без изменения клиента; основа Strategy, Factory, DI и принципа подстановки Лисков.

### Определение

**Полиморфизм** (греч. «много форм») — один и тот же вызов может вести себя по-разному в зависимости от фактического типа объекта.

### Виды

| Вид | Когда определяется | Механизм | Пример |
|---|---|---|---|
| **Перегрузка (overloading)** | компиляция | разные сигнатуры методов | `print(int)`, `print(String)` |
| **Переопределение (overriding)** | runtime | динамическая диспетчеризация | `Animal.speak()` → `Dog.speak()` |
| **Параметрический** | компиляция | generics | `List<T>` |
| **Через интерфейс** | runtime | реализация интерфейса | `PaymentMethod.pay()` |

### Пример runtime-полиморфизма

```java
interface Animal {
    String speak();
}

class Dog implements Animal {
    public String speak() { return "Woof"; }
}

class Cat implements Animal {
    public String speak() { return "Meow"; }
}

public class Zoo {
    public static void main(String[] args) {
        List<Animal> animals = List.of(new Dog(), new Cat());
        for (Animal a : animals) {
            System.out.println(a.speak()); // dynamic dispatch
        }
    }
}
```

Компилятор видит `Animal.speak()`, JVM выбирает реализацию по фактическому классу объекта (vtable/itable).

### Перегрузка vs переопределение

| Критерий | Overloading | Overriding |
|---|---|---|
| Где | один класс/иерархия | подкласс |
| Сигнатура | разная (параметры) | та же |
| Выбор | compile-time | runtime |
| Возврат | может отличаться | ковариантный |
| Модификаторы | — | нельзя сузить доступ, `final`/`static`/`private` не переопределяются |
| Аннотация | — | `@Override` |

```java
class Printer {
    void print(int x) { System.out.println("int " + x); }
    void print(String s) { System.out.println("String " + s); }
}
```

### Абстракция и подстановка

- **Upcasting:** `Animal a = new Dog();` — безопасно.
- **Downcasting:** `Dog d = (Dog) a;` — требует проверки (`instanceof`), иначе `ClassCastException`.
- **Абстрактный класс** — частичная реализация; **интерфейс** — контракт (с default-методами).
- **LSP (Liskov):** подкласс должен быть заменяем базовым без нарушения контракта; нарушения — изменение постусловий, выброс непредусмотренных исключений, ослабление инвариантов.

### Зачем нужен

- **Расширяемость:** новый тип — новый класс, клиент не меняется (OCP).
- **Слабая связанность:** код зависит от интерфейса.
- **Тестируемость:** mock-реализации.
- **Паттерны:** Strategy, Factory, Template Method, Visitor, DI.
- **Полиморфная коллекция:** `List<Animal>` обрабатывает разные типы единообразно.

**Ограничения:** чрезмерная иерархия усложняет; полиморфизм не заменяет композицию; злоупотребление `instanceof` — признак нарушения LSP/OCP.

> Материал согласован с лекциями СТСР. Темы, которые на слайдах были представлены только схемами/примерами (JSP/JSTL, Spring Data/Security, Dockerfile, OOP-вопросы), дополнены стандартными сведениями.
