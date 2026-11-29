package com.example.messy;
import java.util.List;
import java.util.ArrayList;
import java.io.File;   // unused: google-java-format removes it
import static java.util.Objects.requireNonNull;
/** A badly formatted class used to test formatting. */
public   class Unformatted{
private final List<String> items=new ArrayList<>();
    public Unformatted( List<String> initial ){ requireNonNull(initial);
        items.addAll(initial);}
  static String describe(Object o){return switch(o){case Integer i when i>0->"positive";case String s->"string "+s;default->"other";};}
public void add(String item){if(item==null){throw new IllegalArgumentException("item must not be null and this message is deliberately long so it gets wrapped");}items.add(item);}
        record Pair<A,B>(A first,B second){}
}
